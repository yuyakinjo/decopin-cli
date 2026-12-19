import type { PageTranslation } from '../../../i18n.ts';

export default {
  title: 'セットアップ',
  description:
    'プロジェクトを新しく作るか、既存のプロジェクトに decopin-cli を追加します。',
  blocks: {
    'To add commands and other convention files after setup, use [`gen`](/guides/scaffold/).':
      'セットアップ後にコマンドやほかの規約ファイルを追加するには [`gen`](/guides/scaffold/) を使います。',
    '## By hand': '## 手で導入する',
    'Your `tsconfig.json` needs the JSX settings. **Without them TypeScript and Bun both look for React** and the build fails with `Could not resolve: react/jsx-runtime` (`decopin build` / `decopin dev` warn you about these two settings, unless your tsconfig uses `extends`).':
      '`tsconfig.json` には JSX の設定が必要です。**これが無いと TypeScript も Bun も React を探しに行き**、ビルドが `Could not resolve: react/jsx-runtime` で失敗します (tsconfig が `extends` を使っていない限り、`decopin build` / `decopin dev` がこの 2 つの設定について警告します)。',
    '`.decopin/types.d.ts` is where the generated types land. Keep it in `include`, and keep `.decopin/` out of version control.':
      '生成された型は `.decopin/types.d.ts` に置かれます。これを `include` に入れておき、`.decopin/` はバージョン管理から外してください。',
    '## Build and watch': '## ビルドと監視',
    '`build` prints one node per command with the files that produced it, so the conventions are readable right where they took effect:':
      '`build` はコマンドごとに 1 つのノードを、それを形作ったファイルと一緒に表示します。どの規約がどこで効いたのかをその場で読み取れます:',
    'The marker before each file says which of the three kinds it is, and the legend under the tree repeats it. An inherited file is named by where it sits, so you know which directory to open. Root-only files apply everywhere, so they are listed once at the bottom rather than on every node. Terminals without UTF-8 get `f`, `^` and `*` instead.':
      '各ファイルの前の記号は 3 種類のどれかを表し、ツリーの下の凡例でも同じことを示しています。継承されるファイルは置かれている場所で表示されるので、どのディレクトリを開けばよいかがわかります。ルート専用ファイルはどこにでも効くので、各ノードではなく末尾に一度だけ並べます。UTF-8 が使えない端末では代わりに `f`、`^`、`*` が出ます。',
    "With `--annotate`, `decopin dev` also fills in the `CmdProps<'…'>` annotation when it sees a `cmd.tsx` without one, so a new command is typed as soon as the file is saved. The `dev` script that `decopin init` writes passes the flag; without it, `dev` leaves your source alone.":
      "`--annotate` を付けると、`decopin dev` は注釈の無い `cmd.tsx` を見つけて `CmdProps<'…'>` の注釈も書き足します。新しいコマンドは保存した瞬間から型が付きます。`decopin init` が書く `dev` スクリプトにはこのフラグが付いています。付けなければ `dev` はソースに手を触れません。",
    '<video src="/assets/conventions/dev.mp4" controls autoplay muted loop playsinline aria-label="Before decopin dev --annotate runs, app/hello/cmd.tsx has no type annotation and tsc reports that args and options implicitly have an any type. Once it runs, CmdProps&lt;\'hello\'&gt; is added to the props and tsc passes."></video>':
      '<video src="/assets/conventions/dev.mp4" controls autoplay muted loop playsinline aria-label="decopin dev --annotate を走らせる前は app/hello/cmd.tsx に型注釈が無く、tsc は args と options が暗黙の any だと報告する。走らせると props に CmdProps&lt;\'hello\'&gt; が書き足され、tsc が通る。"></video>',
    "The same pass annotates declaration files with their return type — `ArgvDefinition`, `StdinDefinition`, `OutputDefinition`, `ShellDefinition`, `EnvDefinition`, `VersionDefinition`, and `DataResult<'…'>` for a `data.tsx` whose command declares an `output.tsx`:":
      "同じ処理で、宣言ファイルにも戻り値の型を書き足します。`ArgvDefinition`、`StdinDefinition`、`OutputDefinition`、`ShellDefinition`、`EnvDefinition`、`VersionDefinition`、そして `output.tsx` を宣言したコマンドの `data.tsx` には `DataResult<'…'>` です:",
    'Files that already carry a return type are left untouched, byte for byte. The JSX ones say that the file returns an element and nothing more — a JSX expression cannot carry a type argument, so the shape inside is checked when the CLI builds, not while you type. `DataResult` is the exception: it does not go through JSX, so a `data.tsx` that disagrees with its `output.tsx` fails to type-check. See [data.tsx and output.tsx](/conventions/data/).':
      'すでに戻り値の型を持つファイルは 1 バイトも変えずにそのまま残します。JSX のファイルの型が表すのは「要素を返す」ということだけです。JSX の式は型引数を持てないので、中身の形は入力中ではなく CLI のビルド時に検査されます。`DataResult` は例外です。JSX を通らないので、`output.tsx` と食い違う `data.tsx` は型検査で落ちます。[data.tsx と output.tsx](/conventions/data/) を参照してください。',
    '## Distributing': '## 配布する',
    '`bun build --compile --aot` turns `dist/index.js` into a single binary that does not need Bun on the target machine. `--aot` compiles it to machine code at build time: compared with `--bytecode`, startup drops by about a third on Linux and the binary is less than half the size. See [Startup cost](/guides/startup-cost/).':
      '`bun build --compile --aot` を使うと、`dist/index.js` を配布先に Bun が無くても動く単一のバイナリにできます。`--aot` はビルド時にマシンコードへ変換します。`--bytecode` と比べて、Linux では起動時間がおよそ 3 分の 1 縮み、バイナリは半分以下の大きさになります。[起動コスト](/guides/startup-cost/) を参照してください。',
    'Bun still marks `--aot` as experimental, so a few things to know:':
      'Bun はまだ `--aot` を実験的な機能としているので、次の点に気をつけてください:',
    "- Pass `dist/index.js`, not `.decopin/entry.ts`. Given TypeScript, `--aot` type-checks it and refuses to build on a type error; leave that to `tsc`.\n- Leave out `--trim`. It makes the binary smaller but starts slower.\n- The build warns `TS100058` about a `new RegExp` that is not a constant. It comes from the framework's argument validation and is harmless.\n- Unlike a `--bytecode` binary, it does not read `.env` or `bunfig.toml` from the directory it runs in. If your CLI relied on `.env`, add `--compile-autoload-dotenv`.\n- `--aot` builds only for the platform it runs on. To build for another one, use `--compile --bytecode --target=<target>` instead.":
      '- 渡すのは `dist/index.js` で、`.decopin/entry.ts` ではありません。TypeScript を渡すと `--aot` は型を検査し、型エラーがあるとビルドしません。型の検査は `tsc` に任せてください。\n- `--trim` は付けないでください。バイナリは小さくなりますが、起動は遅くなります。\n- ビルドすると、定数でない `new RegExp` について `TS100058` の警告が出ます。フレームワークの引数の検証から出るもので、害はありません。\n- `--bytecode` のバイナリと違い、実行したディレクトリの `.env` や `bunfig.toml` を読みません。CLI が `.env` に頼っていたなら `--compile-autoload-dotenv` を付けてください。\n- `--aot` が作れるのは、ビルドしたのと同じプラットフォーム向けだけです。ほかのプラットフォーム向けには、代わりに `--compile --bytecode --target=<target>` を使ってください。',
  },
} satisfies PageTranslation;
