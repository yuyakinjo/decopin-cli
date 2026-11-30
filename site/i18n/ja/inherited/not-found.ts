import type { PageTranslation } from '../../../i18n.ts';

export default {
  title: 'not-found.tsx と notFound()',
  description:
    '未知のサブコマンドにも、コマンドが見つけられなかった値にも使える 1 つのビュー。候補の提示まで自動で行います。',
  blocks: {
    '<video src="/assets/conventions/not-found.mp4" controls autoplay muted loop playsinline aria-label="Adding app/user/not-found.tsx replaces the built-in view under user for both a notFound() call (no such user) and an unknown subcommand, while an unknown top-level command keeps the built-in view."></video>':
      '<video src="/assets/conventions/not-found.mp4" controls autoplay muted loop playsinline aria-label="app/user/not-found.tsx を足すと、user の下では notFound() の呼び出し (存在しないユーザー) も未知のサブコマンドも独自の表示に変わる。トップレベルの未知のコマンドは組み込みの表示のまま。"></video>',
    '`notFound()` can be called from anywhere in a command. It renders the nearest `not-found.tsx` and picks the exit code, and if you hand it the valid values it works out the suggestion for you:':
      '`notFound()` はコマンドのどこからでも呼べます。いちばん近い `not-found.tsx` を描画して終了コードを選び、有効な値を渡せば候補の提示まで自動で行います:',
    '`not-found.tsx` is inherited from parent directories the way `error.tsx` is, so a subcommand can have its own wording. One view serves both cases, an unknown command and a `notFound()` call, and tells them apart with `what`. Under `--json` the failure is structured with `code: "not-found"`.':
      '`not-found.tsx` は `error.tsx` と同じように親ディレクトリから継承されるので、サブコマンドごとに言い回しを変えられます。未知のコマンドと `notFound()` の呼び出しの両方を 1 つのビューが受け持ち、`what` で区別します。`--json` では `code: "not-found"` として構造化された失敗になります。',
    "An unknown subcommand goes to the nearest group's `not-found.tsx`: `cli user shwo` renders `app/user/not-found.tsx` if there is one, and otherwise the next one up. At the root, `not-found.tsx` is also the view for a command that matches no group at all (`cli usre list`), which is why it is listed under both inherited and root-only files.":
      '未知のサブコマンドは、いちばん近いグループの `not-found.tsx` が受け持ちます。`cli user shwo` なら `app/user/not-found.tsx` があればそれを、無ければ親のものを描画します。ルートに置いた `not-found.tsx` は、どのグループにも当たらないコマンド (`cli usre list`) に対するビューにもなります。継承されるファイルとルート専用ファイルの両方に挙がっているのはそのためです。',
    'The suggestion and `available` are scoped to that group as well. For `cli user shwo`, only the subcommands of `user` are compared with `shwo`, and `available` lists only the commands under `user`, so `cli user xxxx` gets the list instead of a far-fetched guess. A word that matches no group is compared with every command path, so `cli usre list` still suggests `user list`.':
      '候補と `available` も同じグループに絞られます。`cli user shwo` なら `shwo` と比べるのは `user` のサブコマンドだけで、`available` にも `user` の下のコマンドだけが並びます。そのため `cli user xxxx` には的外れな候補ではなく一覧が出ます。どのグループにも当たらない語はコマンドのパス全体と比べるので、`cli usre list` には今までどおり `user list` が提案されます。',
    '## Using the suggestion machinery yourself':
      '## 候補提示の仕組みを自分で使う',
    'The suggestion machinery is exported rather than kept inside the framework, so you can use it for your own values:':
      '候補提示の仕組みはフレームワークの内側に閉じず export しているので、自分の値にも使えます:',
  },
} satisfies PageTranslation;
