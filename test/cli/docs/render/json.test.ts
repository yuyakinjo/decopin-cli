/**
 * `decopin docs --format json` (src/cli/docs/render/json.ts)。
 *
 * 別の道具が読む形なので、形そのもの (版・型の 2 通りの載せ方・走らせて
 * いない例の表し方) を固定する
 */
import { describe, expect, test } from 'bun:test';

import {
  DOCS_JSON_VERSION,
  renderJson,
} from '../../../../src/cli/docs/render/json.ts';
import type { DocsJson } from '../../../../src/cli/docs/render/json.ts';
import { RESULT } from './fixture.ts';

const json = JSON.parse(renderJson(RESULT)) as DocsJson;
const hello = json.commands[0] as DocsJson['commands'][number];

describe('読む側が分岐できるよう、形の版とプログラム名を先頭に置く', () => {
  test('version と program を持つ', () => {
    expect(json.version).toBe(DOCS_JSON_VERSION);
    expect(json.program).toBe('cli');
    expect(json.commands.map((command) => command.name)).toEqual([
      'hello',
      'user/list',
    ]);
  });
});

describe('型は help の表記と JSON Schema の両方で載せる', () => {
  test('制約は schema にだけ載り、表記は help と同じ', () => {
    expect(hello.options).toEqual([
      {
        name: 'times',
        alias: 't',
        type: 'number',
        schema: { type: 'integer', minimum: 1, maximum: 2 },
        required: false,
        default: 1,
        description: 'repeat count',
      },
    ]);
  });

  test('打つときの名前と呼び方を、Markdown 版と同じ形で持つ', () => {
    expect(json.commands[1]?.command).toBe('cli user list');
    expect(hello.usage).toBe('cli hello [name] [-t, --times <number>]');
  });
});

describe('例は走らせたかどうかで形を分ける', () => {
  test('走らせた例は終了コードと出力を持つ', () => {
    expect(hello.examples[1]).toEqual({
      command: 'cli hello --times 9',
      ran: true,
      exitCode: 2,
      output: 'Invalid usage: --times\n',
    });
  });

  test('走らせていない例は ran: false で、終了コードを持たない', () => {
    expect(json.commands[1]?.examples).toEqual([
      { command: 'cli user list --all', ran: false },
    ]);
  });
});
