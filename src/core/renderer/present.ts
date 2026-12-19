/**
 * ストリーミング・ドキュメントの書き出し (ADR 22)。
 *
 * トップレベルを**順に**評価し、静的な部分は到達した時点で flush、
 * `<Dynamic>` の島に当たったら source が尽きるまで stderr の領域を描き換え、
 * 最後のフレームを残して続きを評価する。島より後ろの async コンポーネントを
 * 先に待つと、source の中で解決される Promise とデッドロックするため、
 * 全体を一度に評価してはいけない。
 *
 * 領域の描き換えは stderr が TTY のときだけ。パイプや CI では途中のフレームを
 * 描かず、最終フレームだけを 1 回書く (エスケープ列でログを汚さない)。
 */
import { isElement, isHost } from '../jsx/types.ts';
import type { AnyComponent, Renderable, RenderInput } from '../jsx/types.ts';
import { serialize } from './ansi.ts';
import type { ColorDepth } from './color.ts';
import { RenderError } from './errors.ts';
import { evaluate, isAsyncIterable } from './evaluate.ts';
import { layout } from './layout.ts';
import type { RenderNode } from './node.ts';
import { colorDepthFor, renderTree, supportsUnicode } from './render.ts';
import type { RenderOptions } from './render.ts';
import { displayWidth, graphemes, terminalWidth } from './width.ts';
import { write, writeChunk } from './writer.ts';
import type { WritableLike, WriteTargets } from './writer.ts';

/** present() の設定。描画の設定に加えて書き出し先を差し替えられる */
export interface PresentOptions extends RenderOptions {
  /** 書き出し先 (テストから差し替えるため) */
  targets?: WriteTargets;
  /**
   * 端末の行数 (省略時は process.stderr.rows、無ければ 24)。
   * `<Dynamic>` のフレームがこれより高いと末尾を優先して切り詰める (ADR 40)
   */
  rows?: number;
  /** 非 TTY での島の扱い (ADR 60)。MCP の下で使う */
  islands?: IslandOptions;
}

/**
 * 非 TTY のときの島の行き先 (ADR 60)。省略時は ADR 22 のまま
 * (途中のフレームは描かず、最終フレームだけを stderr に 1 回)
 */
export interface IslandOptions {
  /** source の値ごとのフレーム (色なし)。描き直しはしないので外へ渡すだけ */
  onFrame?: (text: string) => void;
  /** 島が閉じた (決着・失敗のどちらでも)。以後 onFrame は呼ばれない */
  onClose?: () => void;
  /** 最終フレームを書く fd。省略時は stderr */
  settle?: 'stdout' | 'stderr';
}

type DynamicNode = Extract<RenderNode, { kind: 'dynamic' }>;

/**
 * exit とシグナルの購読。Bun の型定義はイベント名のオーバーロードが
 * 揃っていないので、文字列で扱う最小の形に絞る
 */
type ProcessEvents = {
  on(event: string, listener: () => void): void;
  once(event: string, listener: () => void): void;
  removeListener(event: string, listener: () => void): void;
  listenerCount(event: string): number;
};

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

/**
 * トップレベルを順に評価する generator。
 * 島より後ろの兄弟は、島の駆動が終わって次を取り出すまで評価されない。
 * 関数コンポーネント (Fragment 含む) は呼んで戻り値へ潜り、
 * 組み込みノードに行き着いたところで evaluate() に渡して深く確定させる
 */
async function* documentNodes(node: RenderInput): AsyncGenerator<RenderNode> {
  if (node === null || node === undefined || typeof node === 'boolean') return;
  if (isThenable(node)) {
    yield* documentNodes((await node) as Renderable);
    return;
  }
  if (Array.isArray(node)) {
    for (const child of node) yield* documentNodes(child);
    return;
  }
  if (isElement(node) && !isHost(node.type)) {
    const result = await (node.type as AnyComponent)(node.props as never);
    yield* documentNodes(result);
    return;
  }
  const evaluated = await evaluate(node);
  if (evaluated.kind === 'group') {
    for (const child of evaluated.children) yield child;
    return;
  }
  yield evaluated;
}

const ESC = '\u001b';
const HIDE_CURSOR = `${ESC}[?25l`;
const SHOW_CURSOR = `${ESC}[?25h`;

/** カーソルを隠したまま殺されないように見張るシグナルと、慣習の終了コード (128 + 番号) */
const EXIT_SIGNALS: ReadonlyArray<readonly [string, number]> = [
  ['SIGHUP', 129],
  ['SIGINT', 130],
  ['SIGTERM', 143],
];

/** CSI と OSC の列。幅の計測では落とす */
// eslint-disable no-control-regex -- エスケープ列を落とすのが目的
const ESCAPES =
  /\u001b\[[0-9;?]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g;
// eslint-enable no-control-regex

/**
 * フレームが端末で占める行数。折り返しを考慮する
 * (幅の計測は表示幅。String.length は日本語や絵文字でずれる)
 */
export function frameRows(text: string, columns: number): number {
  const lines = text.split('\n');
  // 末尾の改行が作る空要素は行にならない
  if (lines[lines.length - 1] === '') lines.pop();
  let rows = 0;
  for (const line of lines) {
    const width = displayWidth(line.replace(ESCAPES, ''));
    rows += Math.max(1, Math.ceil(width / columns));
  }
  return rows;
}

/** 前のフレームの領域を消して、カーソルを領域の先頭に戻す */
function eraseSequence(rows: number): string {
  if (rows === 0) return '';
  return `${ESC}[${rows}A\r${ESC}[0J`;
}

/** 端末の行数。取得できなければ 24 (terminalWidth の 80 と同じ、VT100 の既定) */
function terminalHeight(rows?: number): number {
  return rows !== undefined && rows > 0 ? rows : 24;
}

/**
 * 表示幅が columns に収まるまで末尾を落とす (省略行を 1 物理行に留めるため)。
 * 書記素単位で落とす。code unit で切るとサロゲートペアや結合文字を割る
 */
function fitWidth(text: string, columns: number): string {
  const units = graphemes(text);
  while (units.length > 0 && displayWidth(units.join('')) > columns) {
    units.pop();
  }
  return units.join('');
}

/**
 * フレームを端末の高さに収める (ADR 40)。
 *
 * 物理行が `rows - 1` を超えるなら**先頭の論理行から捨てて末尾を残す**。
 * 進捗系は最新の情報が末尾に来るため。捨てた分は省略行 1 行で示し、
 * それも予算に含める。カーソル行を 1 行残すのは、最終行の改行で画面が
 * スクロールして消去の数学が崩れないようにするため。
 * 端末より高いフレームは `ESC[nA` が最上段で止まってスクロールアウトした
 * 行に届かず、repaint のたびに前フレームの頭がスクロールバックに堆積する。
 * 既知の限界: 1 論理行だけで予算を超えるときはその 1 行を予算超過のまま残す
 * (何も描かないよりは崩れが小さい)
 */
function clampFrame(
  text: string,
  columns: number,
  rows: number,
  unicode: boolean,
  depth: ColorDepth
): string {
  const budget = Math.max(1, rows - 1);
  if (frameRows(text, columns) <= budget) return text;

  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();

  // 末尾から予算に収まるだけ拾う。省略行のぶん 1 行は必ず空けておく
  const kept: string[] = [];
  let used = 0;
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index] as string;
    const physical = frameRows(`${line}\n`, columns);
    // 最後の 1 行は予算を超えても残す (何も描かないよりは崩れが小さい)
    if (kept.length > 0 && used + physical + 1 > budget) break;
    kept.unshift(line);
    used += physical;
  }

  const dropped = lines.length - kept.length;
  // 幅はプレーンな文字列で決め、装飾は後から。省略行は本文と見分けるため dim
  const marker = fitWidth(
    `${unicode ? '…' : '...'} (${dropped} more line${dropped === 1 ? '' : 's'})`,
    columns
  );
  const styled = serialize(
    [{ fd: 2, text: marker, style: { dim: true } }],
    depth
  );
  return `${styled}\n${kept.join('\n')}\n`;
}

/** 島を駆動する。source が尽きるまで描き、最後のフレームを残す */
async function driveIsland(
  island: DynamicNode,
  options: PresentOptions
): Promise<void> {
  // 別名は関数の中に置く。モジュールの最上位に置くと、dist/index.js では遅延初期化の
  // var になり、bun compile --aot が process 全体を使うとみて 4 MB ほど太る (ADR 12)
  const events = process as unknown as ProcessEvents;
  const err: WritableLike = options.targets?.stderr ?? process.stderr;
  const isTTY = options.isTTY?.stderr ?? process.stderr.isTTY === true;
  const depth = colorDepthFor('stderr', options);
  const env = options.env ?? process.env;
  const unicode = options.unicode ?? supportsUnicode(env);
  const explicitColumns = options.columns !== undefined;
  let columns = terminalWidth(
    options.columns ?? process.stderr.columns ?? process.stdout.columns
  );
  const explicitRows = options.rows !== undefined;
  let rows = terminalHeight(
    options.rows ?? process.stderr.rows ?? process.stdout.rows
  );

  /** 描き直しの回数。<Spinner> のコマを進める (ADR 23) */
  let tick = 0;

  const frameText = async (
    value: unknown,
    colors: typeof depth = depth
  ): Promise<string> => {
    const tree = await evaluate(island.frame(value));
    const { segments, exitCode } = layout(tree, { columns, unicode, tick });
    // 終了コードは静的なドキュメントで宣言するもの。フレームの中では誤り
    if (exitCode !== undefined) {
      throw new RenderError(
        '<Exit> cannot appear inside <Dynamic>. Declare it after the region instead'
      );
    }
    // 島はまるごと stderr の領域なので、フレーム内の fd 指定は見ない
    const text = serialize(segments, colors);
    return text === '' || text.endsWith('\n') ? text : `${text}\n`;
  };

  let latest: { value: unknown } | undefined;
  let previousRows = 0;
  let painting = false;
  let closed = false;
  let tickError: unknown;
  /** 進行中の repaint。島を閉じる前に必ず合流する */
  let inflight: Promise<void> = Promise.resolve();
  /** 直前に描いたフレームが切り詰められたか。決着後に完全形へ描き直す判断に使う */
  let clamped = false;

  const paint = async (value: unknown): Promise<void> => {
    // 端末より高いフレームは末尾を優先して切り詰める。消去の行数も切り詰め後で数える
    const full = await frameText(value);
    const text = clampFrame(full, columns, rows, unicode, depth);
    clamped = text !== full;
    tick += 1;
    writeChunk(err, `${eraseSequence(previousRows)}${text}`);
    previousRows = frameRows(text, columns);
  };

  /**
   * repaint の失敗で source の待機を打ち切るための口。
   * source が永久に待っていても、フレームが壊れたら present() は落ちる
   */
  let rejectTick: (error: unknown) => void = () => {};
  const tickFailed = new Promise<never>((_, reject) => {
    rejectTick = reject;
  });
  // race に参加しない経路 (非 TTY や完了後) では未処理拒否にしない
  tickFailed.catch(() => {});

  /** interval とリサイズからの再描画。描画中や完了後は何もしない */
  const repaint = (): void => {
    if (closed || latest === undefined || painting) return;
    painting = true;
    inflight = paint(latest.value)
      .catch((error) => {
        tickError = error;
        rejectTick(error);
      })
      .finally(() => {
        painting = false;
      });
  };

  const onResize = (): void => {
    // 明示された幅は文書全体の前提なので、リサイズでも動かさない
    if (!explicitColumns) {
      columns = terminalWidth(process.stderr.columns ?? process.stdout.columns);
    }
    if (!explicitRows) {
      rows = terminalHeight(process.stderr.rows ?? process.stdout.rows);
    }
    repaint();
  };

  const restoreCursor = (): void => {
    writeChunk(err, SHOW_CURSOR);
  };

  /**
   * 島の寿命。決着・失敗・シグナルのどれで終わっても abort する。
   * 関数の source はこれを受け取り、待っている処理を自分で打ち切れる
   */
  const controller = new AbortController();

  const signalHandlers: Array<[string, () => void]> = [];
  let timer: ReturnType<typeof setInterval> | undefined;
  try {
    if (isTTY) {
      writeChunk(err, HIDE_CURSOR);
      // 途中で殺されてもカーソルは返す。process.exit() は exit を発火するが、
      // ハンドラの無いシグナルの既定終了は exit を発火しない (実測)
      events.once('exit', restoreCursor);
      for (const [signal, code] of EXIT_SIGNALS) {
        const handler = (): void => {
          controller.abort(new Error(`received ${signal}`));
          restoreCursor();
          // once なので自分は外れている。他にハンドラがいれば終了はそちらに任せる
          if (events.listenerCount(signal) === 0) process.exit(code);
        };
        signalHandlers.push([signal, handler]);
        events.once(signal, handler);
      }
      events.on('SIGWINCH', onResize);
      if (island.interval !== undefined) {
        timer = setInterval(repaint, island.interval);
      }
    }

    const source =
      typeof island.source === 'function'
        ? island.source(controller.signal)
        : island.source;
    if (!isAsyncIterable(source)) {
      throw new RenderError(
        '<Dynamic source> function must return an AsyncIterable (an async generator works)'
      );
    }
    const iterator = source[Symbol.asyncIterator]();
    try {
      while (true) {
        // repaint の失敗と source の次の値を競わせる (TTY のときだけ tick がある)
        const result = isTTY
          ? await Promise.race([iterator.next(), tickFailed])
          : await iterator.next();
        if (result.done === true) break;
        latest = { value: result.value };
        if (!isTTY) {
          // 外へ渡す先があるときだけ、値ごとに組む (ADR 60)
          const onFrame = options.islands?.onFrame;
          if (onFrame !== undefined) onFrame(await frameText(result.value, 0));
          continue;
        }
        // source からの値は取りこぼさず順に描く (interval の再描画とは重ねない)
        while (painting) await inflight;
        painting = true;
        try {
          await paint(result.value);
        } finally {
          painting = false;
        }
      }
    } catch (error) {
      closed = true;
      // 待っている source を起こしてから return() を促す
      controller.abort(error);
      // generator の後始末 (finally) を促す。await してはいけない —
      // source が await の途中だと、それが解決するまで return() は
      // 処理されず、永遠に待つ source ではここでデッドロックする
      try {
        void iterator.return?.(undefined)?.then(undefined, () => {});
      } catch {
        // 中断時の後始末の失敗は元のエラーを優先する
      }
      throw error;
    }

    // 島を閉じる: 以後の repaint を止め、進行中の repaint に合流してから確定する
    closed = true;
    await inflight;
    if (tickError !== undefined) throw tickError;

    // 決着したフレームは誰も消さないので、切り詰めは要らない (ADR 40)。
    // TTY で切り詰めていたなら完全形に描き直す。スクロールしてもそれはもう
    // 静的な出力で、パイプに残る形と一致する。非 TTY は最終フレームだけを 1 回
    if (latest === undefined) return;
    if (!isTTY) {
      const fd = options.islands?.settle ?? 'stderr';
      const target: WritableLike =
        fd === 'stderr' ? err : (options.targets?.stdout ?? process.stdout);
      writeChunk(
        target,
        await frameText(
          latest.value,
          fd === 'stderr' ? depth : colorDepthFor('stdout', options)
        )
      );
    } else if (clamped) {
      writeChunk(
        err,
        `${eraseSequence(previousRows)}${await frameText(latest.value)}`
      );
    }
  } finally {
    closed = true;
    options.islands?.onClose?.();
    controller.abort();
    if (timer !== undefined) clearInterval(timer);
    if (isTTY) {
      events.removeListener('SIGWINCH', onResize);
      for (const [signal, handler] of signalHandlers) {
        events.removeListener(signal, handler);
      }
      events.removeListener('exit', restoreCursor);
      writeChunk(err, SHOW_CURSOR);
    }
  }
}

/**
 * JSX をドキュメントとして書き出す。静的な部分は到達した順に flush、
 * `<Dynamic>` は領域として駆動する (ADR 22)。
 *
 * @returns `<Exit>` で宣言された終了コード。宣言がなければ undefined
 */
export async function present(
  node: RenderInput,
  options: PresentOptions = {}
): Promise<number | undefined> {
  let exitCode: number | undefined;
  let buffer: RenderNode[] = [];

  const flush = (): void => {
    if (buffer.length === 0) return;
    const result = renderTree({ kind: 'group', children: buffer }, options);
    write(result, options.targets);
    if (result.exitCode !== undefined) exitCode = result.exitCode;
    buffer = [];
  };

  for await (const child of documentNodes(node)) {
    if (child.kind === 'dynamic') {
      flush();
      await driveIsland(child, options);
      continue;
    }
    buffer.push(child);
  }
  flush();
  return exitCode;
}
