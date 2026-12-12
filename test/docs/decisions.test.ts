/**
 * decisions.md に書いた決定が、コードで破られていないことを検査する。
 *
 * ADR は「決めた時点の事実」なので腐らないが、**決定が守られているか**は
 * 放っておくと崩れる。機械で守れるものはここで守り、守れないものは
 * 理由付きで明示する。
 *
 * ここが落ちたら、直すのはコードとは限らない。**決定そのものが変わったのなら
 * decisions.md を書き換える**のが正しい対応。
 */
import { describe, expect, test } from 'bun:test';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

const DECISIONS = 'docs/decisions.md';

/** ADR をどう守っているか */
type Guard =
  | { kind: 'lint'; label: string; check: () => Promise<string[]> }
  | { kind: 'test'; label: string; file: string }
  | { kind: 'manual'; reason: string };

async function sourceFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      files.push(...(await sourceFiles(path)));
      continue;
    }
    if (/\.tsx?$/.test(entry.name)) files.push(path);
  }
  return files;
}

const srcFiles = await sourceFiles('src');
const srcSources = new Map<string, string>();
for (const file of srcFiles) srcSources.set(file, await Bun.file(file).text());

/**
 * コメントを落として、文字列リテラルの中身だけを取り出す。
 *
 * 素朴に正規表現をかけると JSDoc の日本語まで拾ってしまうので、
 * 文字列とコメントの状態を見ながら 1 文字ずつ進む。
 *
 * **正規表現リテラルは解釈しない。** `/` の後が除算か正規表現かは前の
 * トークンを見ないと決まらないので、そこまではやっていない。代わりに
 * 引用符を含む正規表現 (`` /`{3,}/ `` など) を src/ に書かない、という運用に
 * している。書くとその先のコメントまで文字列として拾い、ここが誤検出する
 */
function stringLiterals(source: string): string[] {
  const literals: string[] = [];
  let index = 0;
  let quote: string | undefined;
  let current = '';

  while (index < source.length) {
    const char = source[index] as string;
    const next = source[index + 1];

    if (quote !== undefined) {
      if (char === '\\') {
        current += source.slice(index, index + 2);
        index += 2;
        continue;
      }
      if (char === quote) {
        literals.push(current);
        current = '';
        quote = undefined;
        index += 1;
        continue;
      }
      current += char;
      index += 1;
      continue;
    }

    if (char === '/' && next === '/') {
      while (index < source.length && source[index] !== '\n') index += 1;
      continue;
    }
    if (char === '/' && next === '*') {
      index += 2;
      while (
        index < source.length &&
        !(source[index] === '*' && source[index + 1] === '/')
      ) {
        index += 1;
      }
      index += 2;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      quote = char;
      index += 1;
      continue;
    }
    index += 1;
  }
  return literals;
}

const JAPANESE = /[ぁ-んァ-ヶ一-龥]/;

/** import 元がその指定子に一致するファイル */
function importersOf(specifier: RegExp): string[] {
  const found: string[] = [];
  for (const [file, source] of srcSources) {
    if (new RegExp(`from '${specifier.source}'`).test(source)) found.push(file);
  }
  return found;
}

const GUARDS: Record<number, Guard> = {
  1: {
    kind: 'lint',
    label: '自作レンダラーを使う (React / Ink に依存しない)',
    check: async () => {
      const importers = importersOf(/(react|react-dom|ink)(\/.*)?/);
      const manifest = (await Bun.file('package.json').json()) as {
        dependencies?: Record<string, string>;
      };
      const deps = Object.keys(manifest.dependencies ?? {}).filter((name) =>
        ['react', 'react-dom', 'ink'].includes(name)
      );
      return [...importers, ...deps.map((name) => `package.json: ${name}`)];
    },
  },
  2: {
    kind: 'test',
    label: '宣言のないコマンドは stdin に触らない',
    file: 'test/core/runtime/run-stdin.test.tsx',
  },
  3: {
    kind: 'lint',
    label:
      'demo/app/ のファイル名が規約に含まれる (綴り違いは黙って無視されるため)',
    check: async () => {
      const { CONVENTION_FILES } =
        await import('../../src/features/conventions/index.ts');
      const { ROOT_ONLY_FILES } =
        await import('../../src/features/root-only/index.ts');
      const allowed = new Set<string>([
        ...CONVENTION_FILES,
        ...ROOT_ONLY_FILES,
      ]);
      const offenders: string[] = [];
      for (const file of await sourceFiles('demo/app')) {
        // `_` で始まるディレクトリは共有コードの置き場なので自由
        if (file.split('/').some((part) => part.startsWith('_'))) continue;
        const base = (file.split('/').pop() as string).replace(/\.tsx?$/, '');
        if (!allowed.has(base)) offenders.push(file);
      }
      return offenders;
    },
  },
  4: {
    kind: 'lint',
    label: '対話的な入力を読むのは choose() だけ (ADR 36 で 1 つ例外を作った)',
    check: async () =>
      importersOf(/node:readline(\/.*)?/).concat(
        [...srcSources]
          .filter(([file]) => file !== 'src/core/runtime/choose.ts')
          .filter(([, source]) => source.includes('setRawMode'))
          .map(([file]) => file)
      ),
  },
  5: {
    kind: 'test',
    label: 'ビルド時にルートを生成する',
    file: 'test/contract/build.test.ts',
  },
  6: {
    kind: 'lint',
    label: 'バリデーションは valibot',
    check: async () => {
      const manifest = (await Bun.file('package.json').json()) as {
        dependencies?: Record<string, string>;
      };
      return manifest.dependencies?.valibot === undefined
        ? ['package.json に valibot がない']
        : [];
    },
  },
  7: {
    kind: 'test',
    label: 'layout.tsx は上位ディレクトリから包む',
    file: 'test/features/conventions/layout/layout.test.tsx',
  },
  8: {
    kind: 'test',
    label: '--help は宣言から生成する',
    file: 'test/features/conventions/help/help.test.tsx',
  },
  9: {
    kind: 'test',
    label: '型はビルド時の codegen で配る',
    file: 'test/core/build/typegen.test.ts',
  },
  10: {
    kind: 'lint',
    label: 'valibot への依存を src/core/validation/ に閉じ込める',
    check: async () =>
      importersOf(/valibot/).filter(
        (file) => !file.startsWith('src/core/validation/')
      ),
  },
  11: {
    kind: 'test',
    label: 'argv の検証は middleware より前',
    file: 'test/features/conventions/middleware/middleware.test.tsx',
  },
  12: {
    kind: 'lint',
    label: '単一ファイルで配る (--splitting は使わない)',
    check: async () => {
      const bundler = srcSources.get('src/core/build/bundler.ts') ?? '';
      return bundler.includes('splitting') ? ['src/core/build/bundler.ts'] : [];
    },
  },
  13: {
    kind: 'lint',
    label: 'middleware は children ではなく next を受け取る',
    check: async () => {
      const middleware =
        srcSources.get('src/features/conventions/middleware/runtime.ts') ?? '';
      const props = /export interface MiddlewareProps[^}]*}/.exec(middleware);
      if (props === null) return ['MiddlewareProps が見つからない'];
      return props[0].includes('children')
        ? ['MiddlewareProps に children がある']
        : [];
    },
  },
  14: {
    kind: 'lint',
    label: '外に出るもの (CLI の出力・生成物・README) は英語',
    check: async () => {
      const offenders: string[] = [];
      for (const [file, source] of srcSources) {
        for (const literal of stringLiterals(source)) {
          if (JAPANESE.test(literal)) {
            offenders.push(`${file}: ${literal.slice(0, 30)}`);
          }
        }
      }

      // README は地の文だけを見る。コードブロックの中は、表示幅の例のように
      // 日本語そのものが題材になることがある
      const readme = await Bun.file('README.md').text();
      const prose = readme.replace(/```[\s\S]*?```/g, '');
      for (const line of prose.split('\n')) {
        if (JAPANESE.test(line))
          offenders.push(`README.md: ${line.slice(0, 30)}`);
      }
      return offenders;
    },
  },
  15: {
    kind: 'lint',
    label: '仕様書を持たない (docs/ は decisions.md だけ)',
    check: async () => {
      const entries = await readdir('docs');
      return entries.filter((name) => name !== 'decisions.md');
    },
  },
  16: {
    kind: 'lint',
    label: '決定を守る仕組みがテストとして存在する (フックには置かない)',
    check: async () => {
      const problems: string[] = [];
      if (!(await Bun.file('test/docs/references.test.ts').exists())) {
        problems.push('test/docs/references.test.ts がない');
      }
      // フックはセッション中しか効かないので、そこに移していないことも見る
      if (await Bun.file('.claude/settings.json').exists()) {
        const settings = await Bun.file('.claude/settings.json').text();
        if (settings.includes('decisions')) {
          problems.push('.claude/settings.json が決定の検査を持っている');
        }
      }
      return problems;
    },
  },
  17: {
    kind: 'test',
    label: '公開するパッケージが壊れていない',
    file: 'test/docs/package.test.ts',
  },
  18: {
    kind: 'test',
    label: 'バージョンは時刻そのもので、人が決めない',
    file: 'test/docs/version.test.ts',
  },
  19: {
    kind: 'test',
    label: '瞬間と暦日で受け付ける入力が違う',
    file: 'test/contract/coercion.test.ts',
  },
  20: {
    kind: 'test',
    label: '非推奨は 1 年後に消す。期限切れは CI が落ちる',
    file: 'test/docs/deprecations.test.ts',
  },
  21: {
    kind: 'test',
    label: '補完の候補は CLI 自身 (__complete) が返す',
    file: 'test/integration/complete.test.tsx',
  },
  22: {
    kind: 'test',
    label: '動的な出力は AsyncIterable 駆動の島に限る',
    file: 'test/core/renderer/present.test.tsx',
  },
  38: {
    kind: 'test',
    label: '実行時に決まる補完候補は complete.tsx (壊れても遅くても落ちない)',
    file: 'test/integration/complete.test.tsx',
  },
  43: {
    kind: 'test',
    label: 'decopin dev は build を回し続ける (型だけでなく dist/ も追従)',
    file: 'test/integration/dev.test.ts',
  },
  44: {
    kind: 'test',
    label: 'decopin dev --annotate は cmd.tsx の props に生成型を書き足す',
    file: 'test/core/build/annotate.test.ts',
  },
  46: {
    kind: 'test',
    label: '宣言ファイルの返り値型を配り、--annotate が書き足す',
    file: 'test/integration/returns.test.ts',
  },
  45: {
    kind: 'test',
    label: '実行例は example.tsx で宣言し、docs はそれだけを実行する',
    file: 'test/integration/docs.test.ts',
  },
  47: {
    kind: 'test',
    label: 'build はコマンドごとの組み立てを木で出す',
    file: 'test/cli/build/tree.test.ts',
  },
  48: {
    kind: 'manual',
    reason: 'ADR 49 で撤回した。守るものは残っていない',
  },
  49: {
    kind: 'lint',
    label: 'Intent の仕組み (test/intent/) を置かない',
    check: async () =>
      (await readdir('test')).includes('intent')
        ? ['test/intent/ が戻っている (ADR 49 で外した)']
        : [],
  },
  54: {
    kind: 'lint',
    label:
      '枠組みの書き込みは writeChunk() を通す (終わる前に書き残しを待てるように)',
    check: async () => {
      // writer.ts は writeChunk() の本体。codegen.ts は生成する entry の文面で、
      // 枠組みのバグを 1 行で知らせる経路 (writeChunk は公開していない)
      const allowed = [
        'src/core/renderer/writer.ts',
        'src/core/build/codegen.ts',
      ];
      // choose() の terminal.write は processTerminal() 経由で writeChunk に届く
      const direct = /(?<![\w.])(?!Bun\.|terminal\.)[\w.]+\.write\(/;
      const violations = [...srcSources]
        .filter(
          ([file, source]) => !allowed.includes(file) && direct.test(source)
        )
        .map(([file]) => `${file} (.write() を直接呼んでいる)`);

      // decopin 自身の CLI は run() を通らないので、自分で待つ
      const bin = srcSources.get('src/cli/bin.ts') ?? '';
      const waits = bin.indexOf('await drainWrites()');
      if (waits === -1 || bin.indexOf('process.exit(') < waits) {
        violations.push(
          'src/cli/bin.ts (process.exit() の前に drainWrites() を待っていない)'
        );
      }
      return violations;
    },
  },
  55: {
    kind: 'lint',
    label:
      '生成された entry は exit の前に closeStdio() を待ち、run() の中では閉じない',
    check: async () => {
      const violations: string[] = [];
      const { generateEntry } = await import('../../src/core/build/codegen.ts');
      const entry = generateEntry('probe', 'probe');
      const closes = entry.indexOf('closeStdio().then(');
      if (closes === -1 || entry.indexOf('process.exit(code)') < closes) {
        violations.push(
          'src/core/build/codegen.ts (entry が process.exit() の前に closeStdio() を待っていない)'
        );
      }
      // 閉じた stream には書けない。run() は同じプロセスで何度も呼ばれる
      const allowed = [
        'src/core/renderer/writer.ts',
        'src/core/build/codegen.ts',
        'src/index.ts',
      ];
      for (const [file, source] of srcSources) {
        if (allowed.includes(file) || !source.includes('closeStdio')) continue;
        violations.push(`${file} (closeStdio() は entry だけが呼ぶ)`);
      }
      return violations;
    },
  },
  63: {
    kind: 'lint',
    label:
      'src/cli/ の外から src/cli/ を import しない (docs のレンダラを CLI に入れない)',
    check: async () => {
      const violations: string[] = [];
      for (const [file, source] of srcSources) {
        if (file.startsWith('src/cli/')) continue;
        // 相対パスで cli/ へ降りる import 指定子を探す
        for (const literal of stringLiterals(source)) {
          if (/^(\.\.?\/)+cli\//.test(literal)) {
            violations.push(`${file} (${literal})`);
          }
        }
      }
      return violations;
    },
  },
  62: {
    kind: 'test',
    label:
      '--yes は予約し、elicitation が使える MCP のホストにはツールの引数に出さない',
    file: 'test/core/runtime/run-yes.test.tsx',
  },
  61: {
    kind: 'test',
    label: 'docs --format json は Markdown と同じ中身を機械向けに出す',
    file: 'test/cli/docs/document.test.ts',
  },
  60: {
    kind: 'test',
    label:
      'MCP の下の <Dynamic> は progress で送り、最終フレームを結果に入れる',
    file: 'test/core/runtime/mcp-progress.test.tsx',
  },
  59: {
    kind: 'test',
    label: 'MCP の下の対話は elicitation で人に聞く (名乗らなければ exit 2)',
    file: 'test/core/runtime/mcp-elicitation.test.ts',
  },
  58: {
    kind: 'test',
    label: '未知のサブコマンドの候補と一覧は、当たったグループの中から出す',
    file: 'test/features/conventions/not-found/run-not-found.test.tsx',
  },
  57: {
    kind: 'test',
    label: '未知のサブコマンドは、最も近いグループの not-found.tsx が受け持つ',
    file: 'test/features/conventions/not-found/run-not-found.test.tsx',
  },
  56: {
    kind: 'test',
    label:
      'LLM 向けのテキスト版は nav.json と frontmatter から作り、リンクは .md を指す',
    file: 'test/docs/site-llms.test.ts',
  },
  53: {
    kind: 'test',
    label: 'ドキュメントサイトの日本語版が英語版とずれない',
    file: 'test/docs/site-i18n.test.ts',
  },
  52: {
    kind: 'test',
    label: '環境変数の検証エラーに、読んだ値を載せない',
    file: 'test/core/validation/env.test.ts',
  },
  51: {
    kind: 'test',
    label: '診断に入る入力は、制御文字を見える表記にしてから出す',
    file: 'test/contract/terminal-safety.test.tsx',
  },
  50: {
    kind: 'test',
    label: '副作用は源で数え、表に無いものは諦める (none は証明ではない)',
    file: 'test/core/build/effects.test.ts',
  },
  40: {
    kind: 'test',
    label: '端末より高い <Dynamic> のフレームは末尾を優先して切り詰める',
    file: 'test/core/renderer/present.test.tsx',
  },
  39: {
    kind: 'test',
    label: 'コマンドの本体は cmd.tsx (旧名 command.tsx も 1 年は受ける)',
    file: 'test/core/build/scanner.test.ts',
  },
  37: {
    kind: 'test',
    label: '--dry-run は渡すだけ (差し替えは実測で断念)',
    file: 'test/core/runtime/run-dry-run.test.tsx',
  },
  36: {
    kind: 'test',
    label: '対話は端末とだけ (choose は関数、パイプでは exit 2)',
    file: 'test/core/runtime/choose.test.tsx',
  },
  35: {
    kind: 'test',
    label: 'shell.tsx: 親シェルへの指示はファイル経由、成功時だけ',
    file: 'test/features/conventions/shell/shell.test.tsx',
  },
  34: {
    kind: 'test',
    label: 'ポリシーは strict だけ (申告させない、unsafeEval で opt-out)',
    file: 'test/core/build/effects-policy.test.ts',
  },
  33: {
    kind: 'test',
    label: 'MCP は宣言の輸出 (annotations は none のときだけ動かす)',
    file: 'test/core/runtime/mcp.test.tsx',
  },
  32: {
    kind: 'test',
    label: '副作用はビルド時に数える (数え方は ADR 50)',
    file: 'test/core/build/effects.test.ts',
  },
  31: {
    kind: 'test',
    label: '環境が整っていないときの形 (認証・ツール不足)',
    file: 'test/core/runtime/signals.test.tsx',
  },
  30: {
    kind: 'test',
    label: 'notFound() と、よくある形の詰め合わせ',
    file: 'test/core/runtime/signals.test.tsx',
  },
  29: {
    kind: 'test',
    label: '--json のときは失敗も構造化して返す',
    file: 'test/core/runtime/run-json-error.test.tsx',
  },
  28: {
    kind: 'test',
    label: 'output.tsx があれば出力の正になる',
    file: 'test/core/runtime/run-output.test.tsx',
  },
  27: {
    kind: 'test',
    label: '--json に出せるかを実行前に見る',
    file: 'test/features/conventions/data/serializable.test.ts',
  },
  41: {
    kind: 'lint',
    label: 'core は features を呼ばない (ディスパッチする 6 ファイルを除く)',
    check: async () => {
      // 規約をディスパッチする側。ここだけは features を知ってよい
      const dispatchers = (file: string) =>
        file === 'src/core/runtime/run.tsx' ||
        file === 'src/core/runtime/mcp.ts' ||
        file.startsWith('src/core/build/');
      const statement =
        /(?:^|\n)\s*(import|export)\b[\s\S]*?from\s*(['"])([^'"]+)\2/g;
      const offenders: string[] = [];
      for (const [file, source] of srcSources) {
        if (!file.startsWith('src/core/') || dispatchers(file)) continue;
        for (const match of source.matchAll(statement)) {
          if (!(match[3] as string).includes('/features/')) continue;
          // 再エクスポートだけの窓口は振る舞いを持たないので許す
          if (match[1] === 'export') continue;
          offenders.push(`${file} → ${match[3]}`);
        }
        // 遅延読み込みで抜け道を作らない
        for (const match of source.matchAll(/\bimport\(\s*(['"])([^'"]+)\1/g)) {
          if ((match[2] as string).includes('/features/')) {
            offenders.push(`${file} → ${match[2]} (dynamic)`);
          }
        }
      }
      return offenders;
    },
  },
  42: {
    kind: 'lint',
    label: 'エラーの見分けは印で行う (instanceof に頼らない)',
    check: async () => {
      const offenders: string[] = [];
      for (const [file, source] of srcSources) {
        // 出自を問う判定。コピーや realm をまたぐと静かに false になる
        for (const match of source.matchAll(
          /\binstanceof\s+(CliError|DeclarationError|RenderError|RpcError|Error)\b/g
        )) {
          const name = match[1] as string;
          const use =
            name === 'Error'
              ? 'Error.isError()'
              : name === 'RpcError'
                ? "errorTag() === 'RpcError'"
                : `is${name}()`;
          offenders.push(`${file}: instanceof ${name} (${use} を使う)`);
        }
      }
      // 印そのものが外れていないか。印は 1 つのシンボルに種類の名前を載せる
      const shared = srcSources.get('src/core/errors.ts') ?? '';
      if (!shared.includes("Symbol.for('decopin.error')")) {
        offenders.push('src/core/errors.ts: 共通の印 decopin.error が無い');
      }
      const tagged: [string, string][] = [
        ['src/core/runtime/errors.ts', 'CliError'],
        ['src/core/errors.ts', 'DeclarationError'],
        ['src/core/renderer/errors.ts', 'RenderError'],
        ['src/core/runtime/mcp.ts', 'RpcError'],
      ];
      for (const [file, tag] of tagged) {
        const source = srcSources.get(file) ?? '';
        if (!source.includes(`[ERROR_TAG] = '${tag}'`)) {
          offenders.push(`${file}: ${tag} の印が無い`);
        }
      }
      // 旧い印は 2027-09-04 まで付け続ける (ADR 20)。期限は deprecations.ts が見張る
      const legacy: [string, string][] = [
        ['src/core/errors.ts', 'decopin.CliError'],
        ['src/core/errors.ts', 'decopin.DeclarationError'],
      ];
      for (const [file, key] of legacy) {
        const source = srcSources.get(file) ?? '';
        if (!source.includes(`Symbol.for('${key}')`)) {
          offenders.push(`${file}: 旧い印 ${key} が期限前に消えている`);
        }
      }
      return offenders;
    },
  },
  26: {
    kind: 'test',
    label: 'パイプを壊さないことを全コマンドで掃いて確かめる',
    file: 'test/contract/pipe-safety.test.tsx',
  },
  25: {
    kind: 'test',
    label: 'データは data.tsx で、表示と分ける',
    file: 'test/core/runtime/run-data.test.tsx',
  },
  24: {
    kind: 'test',
    label: '起動時間は PR ごとに測り、base と比べる',
    file: 'test/docs/bench-report.test.ts',
  },
  23: {
    kind: 'lint',
    label: '描画は時刻を読まない (アニメーションは tick で進む)',
    check: async () =>
      [...srcSources]
        .filter(
          ([file, source]) =>
            (file.startsWith('src/core/renderer/') ||
              file.startsWith('src/core/components/')) &&
            /\b(?:Date\.now|performance\.now|new Date)\b/.test(source)
        )
        .map(([file]) => file),
  },
};

const decisions = await Bun.file(DECISIONS).text();
const adrNumbers = [...decisions.matchAll(/^## ADR (\d+):/gm)].map((match) =>
  Number(match[1])
);

describe('ADR に守る仕組みがある', () => {
  test('すべての ADR が lint / test / manual に分類されている', () => {
    // ADR を足したらここが落ちる。守り方を決めるまで通らない
    const unclassified = adrNumbers.filter(
      (number) => GUARDS[number] === undefined
    );
    expect(unclassified).toEqual([]);
  });

  test('分類したのに消えた ADR が残っていない', () => {
    const orphans = Object.keys(GUARDS)
      .map(Number)
      .filter((number) => !adrNumbers.includes(number));
    expect(orphans).toEqual([]);
  });

  test('test で守るとした ADR は、そのテストが実在する', async () => {
    const missing: string[] = [];
    for (const [number, guard] of Object.entries(GUARDS)) {
      if (guard.kind !== 'test') continue;
      if (!(await Bun.file(guard.file).exists())) {
        missing.push(`ADR ${number}: ${guard.file}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe('決定が守られている', () => {
  for (const [number, guard] of Object.entries(GUARDS)) {
    if (guard.kind !== 'lint') continue;
    test(`ADR ${number}: ${guard.label}`, async () => {
      const violations = await guard.check();
      // 落ちたらコードを直すか、決定が変わったなら decisions.md を書き換える
      expect(violations).toEqual([]);
    });
  }
});
