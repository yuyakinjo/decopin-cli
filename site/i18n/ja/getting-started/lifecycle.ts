import type { PageTranslation } from '../../../i18n.ts';

export default {
  title: 'ライフサイクル',
  description:
    'decopin がファイルを呼ぶ順番と、それぞれの実行がその順番から分かれる場所。',
  blocks: {
    'Every file in `app/` has a fixed place in a run. The diagram follows `cli user show alice` in an app that has every kind of file. The boxes on the side show where other runs leave that order, and which files they call from there.':
      '`app/` のファイルは、どれも実行の中で決まった位置に呼ばれます。図は、すべての種類のファイルを置いたアプリで `cli user show alice` を実行したときの順番です。横の枠は、ほかの実行がどこでその順番から分かれ、そこから何を呼ぶかを示します。',
    'Paths are relative to `app/`, and the indented part runs inside `next()`. Options such as `--fail` and `--halt` belong to the sample app: they make `data.tsx` throw or a middleware stop early.':
      'パスは `app/` からの相対で、字下げした部分が `next()` の内側で動きます。`--fail` や `--halt` などのオプションはサンプルアプリのもので、`data.tsx` に例外を投げさせたり、middleware を途中で止めたりします。',
    '## How the diagram stays correct': '## 図が正しいままである理由',
    'Nobody draws this diagram. `bun run docs:lifecycle` builds the sample app, runs every command shown above, and records each file at the moment it is called. A test fails when the recorded order and this page disagree.':
      'この図は手で描いていません。`bun run docs:lifecycle` がサンプルアプリを組み、上に載っているすべてのコマンドを実行して、各ファイルが呼ばれた瞬間を記録します。記録した順番とこのページが食い違うと、テストが落ちます。',
    '`example.tsx` never runs here: `decopin docs` reads it. For what each file does, see [Project structure](/getting-started/project-structure/).':
      '`example.tsx` はここでは動きません。読むのは `decopin docs` です。各ファイルの役割は [プロジェクト構成](/getting-started/project-structure/) を見てください。',
  },
} satisfies PageTranslation;
