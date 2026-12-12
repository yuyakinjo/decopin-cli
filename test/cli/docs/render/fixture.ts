/**
 * 形式ごとのテストが共有する、集め終えたドキュメント。
 *
 * documentApp() を通さずに手で組む。形式の違いだけを見たいので、ビルドと
 * 例の実行 (test/cli/docs/document.test.ts の側) を毎回待たない。
 * 説明と出力には、そのまま埋めると壊れる文字 (HTML のタグ、制御文字) を入れる
 */
import type { DocsResult } from '../../../../src/cli/docs/document.ts';

export const RESULT: DocsResult = {
  program: 'cli',
  commands: [
    {
      name: 'hello',
      description: 'Greet <someone> & "friends".',
      spec: {
        description: 'Greet <someone> & "friends".',
        args: [
          {
            name: 'name',
            description: 'who to greet',
            required: false,
            defaultValue: 'world',
            variadic: false,
            type: { kind: 'string' },
          },
        ],
        options: [
          {
            name: 'times',
            alias: 't',
            description: 'repeat count',
            required: false,
            defaultValue: 1,
            hidden: false,
            type: { kind: 'number', min: 1, max: 2, integer: true },
          },
          {
            name: 'secret',
            description: 'do not show',
            required: false,
            hidden: true,
            type: { kind: 'boolean' },
          },
        ],
      },
      examples: [
        { args: [], description: 'Greets the world.' },
        { args: ['--times', '9'] },
      ],
      runs: [
        {
          command: 'cli hello',
          args: ['hello'],
          description: 'Greets the world.',
          output: '<b>hello</b>, world\u001b[31m\n',
          exitCode: 0,
          skipped: false,
        },
        {
          command: 'cli hello --times 9',
          args: ['hello', '--times', '9'],
          output: 'Invalid usage: --times\n',
          exitCode: 2,
          skipped: false,
        },
      ],
    },
    {
      name: 'user/list',
      spec: { args: [], options: [] },
      examples: [{ args: ['--all'] }],
      runs: [
        {
          command: 'cli user list --all',
          args: ['user', 'list', '--all'],
          output: '',
          exitCode: 0,
          skipped: true,
        },
      ],
    },
  ],
};
