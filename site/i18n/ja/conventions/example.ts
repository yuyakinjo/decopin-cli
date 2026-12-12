import type { PageTranslation } from '../../../i18n.ts';

export default {
  title: 'example.tsx',
  description:
    '実行できる使用例を宣言すると、decopin docs が実行して出力を貼り込みます。',
  blocks: {
    '<video src="/assets/conventions/example.mp4" controls autoplay muted loop playsinline aria-label="Without app/hello/example.tsx, decopin docs has no Examples section. Once it is added, the examples are run and their output is pasted into the document."></video>':
      '<video src="/assets/conventions/example.mp4" controls autoplay muted loop playsinline aria-label="app/hello/example.tsx が無いうちは decopin docs に Examples の節が無い。追加すると使用例が実行され、その出力がドキュメントに貼り込まれる。"></video>',
    '`decopin docs` turns `app/` into a command reference: every command, how to call it, and — for commands that declare examples — what they actually print. The examples are declared in `example.tsx` next to the command:':
      '`decopin docs` は `app/` をコマンドリファレンスにします。すべてのコマンドと、その呼び出し方、そして使用例を宣言したコマンドについては実際に何を出力するかが載ります。使用例はコマンドの隣の `example.tsx` で宣言します:',
    'Each entry is the argv you would type after the command name, plus an optional one-line `description`. Nothing else is needed: the name, the arguments and the options are already declared in `cmd.tsx` and `argv.tsx`.':
      '各要素は、コマンド名の後ろに打つ argv と、省略可能な 1 行の `description` です。ほかには何も要りません。名前・引数・オプションはすでに `cmd.tsx` と `argv.tsx` で宣言されています。',
    '## Generating the document': '## ドキュメントを生成する',
    'Commands without an `example.tsx` are documented but **never executed**. Generating a document should not be a way to trigger side effects, so only what you declared is run.':
      '`example.tsx` の無いコマンドもドキュメントには載りますが、**実行は一切されません**。ドキュメントの生成が副作用を引き起こす手段になってはいけないので、実行するのは宣言したものだけです。',
    '## Formats': '## 出力形式',
    "| `--format` | What you get |\n| --- | --- |\n| `md` (default) | Markdown with a linked command list, ready to commit next to the code |\n| `text` | The terminal view: each command shown exactly as its `--help`, colored only when stdout is a terminal |\n| `html` | One self-contained page: no scripts, no external CSS or fonts, follows the reader's light / dark setting |\n| `json` | Data for other tools: usage, arguments and options with both the help label and a JSON Schema, and examples |":
      '| `--format` | 得られるもの |\n| --- | --- |\n| `md` (既定) | コマンド一覧にリンクが付いた Markdown。コードの隣にそのままコミットできる |\n| `text` | 端末で読む形。各コマンドは `--help` とまったく同じ見た目で、色は標準出力が端末のときだけ付く |\n| `html` | 1 ファイルで完結するページ。スクリプトも外部の CSS・フォントも持たず、読む人のライト / ダーク設定に従う |\n| `json` | 別の道具が読むためのデータ。使い方・引数・オプション (help の表記と JSON Schema の両方)・使用例 |',
    'Every format is written from the same collected data, so the examples run once and print the same output whichever format you pick. All of this happens at build time: the CLI you ship does not contain any of it, and its bundle size does not change.':
      'どの形式も同じように集めた中身から書き出すので、使用例の実行は 1 回だけで、どの形式を選んでも載る出力は同じです。これはすべてビルド時の処理です。配布する CLI には何も入らず、バンドルサイズも変わりません。',
    '## JSON output': '## JSON で出す',
    '`--format json` writes the same content as the Markdown, shaped for programs that build something else from it (a site, man pages, a tool list). Each command has `path` (the words you type), `command`, `description`, `usage`, `args`, `options` and `examples`. Every argument and option carries `type`, the name that help shows, and `schema`, a JSON Schema built the same way as the MCP `inputSchema`. Hidden options are left out, as in the Markdown.':
      '`--format json` は Markdown と同じ中身を、そこから別のもの (サイト、man ページ、道具の一覧) を組み立てるプログラム向けの形で書き出します。各コマンドは `path` (打つ語)、`command`、`description`、`usage`、`args`、`options`、`examples` を持ちます。引数とオプションはどれも、help に出る型の名前である `type` と、MCP の `inputSchema` と同じ方法で作った JSON Schema である `schema` を持ちます。隠したオプションは Markdown と同じく出しません。',
    'For a `hello` command with a `name` argument (no description) and a `--times` option, running the two examples above gives this (the second example is cut):':
      '引数 `name` (説明なし) とオプション `--times` を持つ `hello` コマンドで上の 2 つの使用例を実行すると、次のようになります (2 つ目の使用例は省略しています):',
    'An example that was not run (`--no-run`) has `"ran": false` and no `exitCode` or `output`, so it never reads as a success. Fields without a value are left out rather than set to `null`.':
      '実行しなかった使用例 (`--no-run`) は `"ran": false` を持ち、`exitCode` も `output` も持ちません。成功したように読めることはありません。値の無い項目は `null` にせず省きます。',
    '## Failing examples': '## 失敗する使用例',
    'An example that exits non-zero is not an error in the generator. Its exit code and output are written into the document as a failure, and the rest of the document is produced as usual — a stale example is easier to notice when it is visible in the docs than when it stops the build.':
      '0 以外で終了する使用例は、生成器のエラーにはなりません。その終了コードと出力が失敗としてドキュメントに書き込まれ、残りは通常どおり生成されます。古くなった使用例は、ビルドを止めるよりもドキュメント上に見えているほうが気づきやすいからです。',
  },
} satisfies PageTranslation;
