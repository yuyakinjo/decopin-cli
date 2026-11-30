/**
 * 未知のコマンドの表示。`app/not-found.tsx` で上書きできる。
 *
 * ルートが決まっていない時点の話なので `error.tsx` の連鎖は通らない。
 * 「どの error.tsx を使うべきか」もまだ決まっていないため。
 */
import { Line, Text } from '../../../core/components/index.ts';
import { DidYouMean } from '../../../core/components/patterns.tsx';
import type { Renderable } from '../../../core/jsx/types.ts';
import { present } from '../../../core/runtime/override.ts';
import type { Presentation } from '../../../core/runtime/override.ts';
import { visibleControls } from '../../../core/text.ts';

/**
 * `not-found.tsx` が受け取る props。
 *
 * 未知のコマンドと、`notFound()` が呼ばれた場合の両方で使う (ADR 30)。
 * どちらかは `what` で見分ける
 */
export interface NotFoundProps {
  /**
   * 何を探していたか。未知のコマンドなら `'command'`、
   * `notFound({ what: 'user' })` なら `'user'`
   */
  what: string;
  /** 見つからなかった値 (コマンドなら空白区切りの名前) */
  requested: string;
  /** 編集距離が近い候補。無ければ undefined */
  suggestion: string | undefined;
  /**
   * 選べる値 (昇順)。未知のコマンドなら、語の先頭が当たったグループの下の
   * コマンド名 (どのグループにも当たらなければ全部。ADR 58)
   */
  available: readonly string[];
  program: string;
  argv: readonly string[];
  cwd: string;
}

/** 利用者の not-found.tsx を試し、失敗時は組み込み表示へ戻す。 */
export function presentNotFound(
  loader: (() => Promise<unknown>) | undefined,
  props: NotFoundProps
): Promise<Presentation> {
  return present(loader, props, <NotFound {...props} />);
}

/**
 * 組み込みの既定表示。
 *
 * `requested` は打たれた値そのもの (`notFound()` なら利用者のコードが渡した値)
 * なので、制御文字は見える表記にしてから出す。1 行に収まるはずの値なので
 * 改行も潰す
 */
export function NotFound(props: NotFoundProps): Renderable {
  const clean = (text: string) => visibleControls(text, { newlines: 'escape' });
  const what = clean(props.what);
  const requested = clean(props.requested);
  const suggestion =
    props.suggestion === undefined ? undefined : clean(props.suggestion);
  const available = props.available.map(clean);
  return (
    <>
      <Line>
        <Text color="red">✖ </Text>
        {/* コマンドは従来の言い回し、資源は Unix の慣用 (No such file) に寄せる */}
        {what === 'command'
          ? `Unknown command: ${requested}`
          : requested === ''
            ? `No such ${what}`
            : `No such ${what}: ${requested}`}
      </Line>
      <DidYouMean
        // コマンドの候補はルーターがグループを踏まえて計算済み (ADR 58)。
        // 無いときに一覧から探し直すと、退けた候補をまた出してしまう
        requested={what === 'command' ? '' : requested}
        from={available}
        suggestion={suggestion}
        label={what === 'command' ? 'Available commands' : 'Available'}
      />
    </>
  );
}
