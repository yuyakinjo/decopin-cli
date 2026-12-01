/**
 * MCP の下の `<Dynamic>` は途中経過を progress で送り、最終フレームを
 * 結果に入れる (ADR 60)。
 *
 * progress はホストが `_meta.progressToken` を付けたときだけ、間引いて送る。
 * 応答の後には送らない。
 */
import { describe, expect, test } from 'bun:test';

import { Dynamic, Line, run } from 'decopin-cli';
import type { RouteTable } from 'decopin-cli';

import { throttleProgress } from '../../../src/core/runtime/mcp.ts';

type Message = Record<string, unknown> & {
  id?: unknown;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
};

function loader(value: unknown) {
  return async () => ({ default: value });
}

async function serve(table: RouteTable, requests: Message[]) {
  const input = (async function* () {
    for (const request of requests) yield `${JSON.stringify(request)}\n`;
  })();
  const received: Message[] = [];
  const stdout = {
    write: (chunk: string) => {
      for (const line of chunk.split('\n')) {
        if (line !== '') received.push(JSON.parse(line) as Message);
      }
    },
  };
  await run(table, {
    argv: ['__mcp'],
    env: {},
    program: 'cli',
    targets: { stdout, stderr: { write: () => {} } },
    stdin: { isTTY: false, read: async () => '', stream: () => input },
  });
  return received;
}

const INIT: Message = {
  jsonrpc: '2.0',
  id: 'init',
  method: 'initialize',
  params: {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'test', version: '0' },
  },
};

function call(id: number, name: string, token?: string): Message {
  return {
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: {
      name,
      arguments: {},
      ...(token === undefined ? {} : { _meta: { progressToken: token } }),
    },
  };
}

function textOf(message: Message | undefined): string {
  const content = message?.result?.content as { text: string }[] | undefined;
  return content?.[0]?.text ?? '';
}

async function* steps() {
  yield 'step 1';
  yield 'step 2';
  yield 'step 3';
}

const table: RouteTable = {
  deploy: {
    cmd: loader(() => (
      <>
        <Line>before</Line>
        <Dynamic source={steps}>
          {(step: string) => <Line>{step}</Line>}
        </Dynamic>
        <Line>after</Line>
      </>
    )),
  },
};

describe('<Dynamic> の途中経過は progress で送る', () => {
  test('progressToken があれば、最初のフレームをすぐ送る', async () => {
    const received = await serve(table, [INIT, call(1, 'deploy', 'tok')]);
    const progress = received.filter(
      (m) => m.method === 'notifications/progress'
    );
    // 残りの 2 つは 1 秒の窓の中で、島が閉じたときに捨てる
    expect(progress.map((m) => m.params)).toEqual([
      { progressToken: 'tok', progress: 1, message: 'step 1' },
    ]);
  });

  test('progress は応答より前にだけ届く', async () => {
    const received = await serve(table, [INIT, call(1, 'deploy', 'tok')]);
    const response = received.findIndex(
      (m) => m.id === 1 && m.method === undefined
    );
    const last = received.findLastIndex(
      (m) => m.method === 'notifications/progress'
    );
    expect(last).toBeGreaterThan(-1);
    expect(last).toBeLessThan(response);
  });

  test('progressToken が無ければ送らない', async () => {
    const received = await serve(table, [INIT, call(1, 'deploy')]);
    expect(
      received.some((m) => m.method === 'notifications/progress')
    ).toBeFalse();
  });
});

describe('島の最終フレームは結果に入る', () => {
  test('前後の静的な出力の間に、ドキュメントの順のまま置く', async () => {
    const received = await serve(table, [INIT, call(1, 'deploy')]);
    const response = received.find((m) => m.id === 1);
    expect(textOf(response)).toBe('before\nstep 3\nafter');
  });
});

describe('throttleProgress', () => {
  const collect = (interval: number) => {
    const sent: Record<string, unknown>[] = [];
    const progress = throttleProgress((p) => sent.push(p), 't', interval);
    return { sent, progress };
  };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  test('窓の中で最後に来たフレームを、窓が明けたときに送る', async () => {
    const { sent, progress } = collect(20);
    progress.frame('a\n');
    progress.frame('b\n');
    progress.frame('c\n');
    await wait(40);
    progress.close();
    expect(sent).toEqual([
      { progressToken: 't', progress: 1, message: 'a' },
      { progressToken: 't', progress: 2, message: 'c' },
    ]);
  });

  test('直前に送ったものと同じテキストは送らない', async () => {
    const { sent, progress } = collect(20);
    progress.frame('a');
    progress.frame('b');
    progress.frame('a');
    await wait(40);
    progress.frame('a');
    progress.close();
    expect(sent.map((p) => p.message)).toEqual(['a']);
  });

  test('close したら、まだ送っていないものは捨てる', async () => {
    const { sent, progress } = collect(20);
    progress.frame('a');
    progress.frame('b');
    progress.close();
    progress.frame('c');
    await wait(40);
    expect(sent.map((p) => p.message)).toEqual(['a']);
  });
});
