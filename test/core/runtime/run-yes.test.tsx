/**
 * `--yes` (ADR 62)。
 *
 * 枠組みが予約し、`confirm()` が読む。どの引数が確認を飛ばすのかを枠組みが
 * 知っているので、MCP で elicitation が使えるときはツールの引数から外せる。
 * 使えないときは、これが `confirm()` を通る唯一の道なので出す
 */
import { describe, expect, test } from 'bun:test';

import { Arg, Argv, confirm, Line, Option, run } from 'decopin-cli';
import type { RouteTable, Terminal } from 'decopin-cli';

function recorder() {
  const chunks: string[] = [];
  return {
    write: (chunk: string) => chunks.push(chunk),
    get text() {
      return chunks.join('');
    },
  };
}

const loader = (value: unknown) => async () => ({ default: value });

/** 打鍵を予め並べた端末。聞かれたかどうかを数える */
function scripted(keys: string[], interactive = true) {
  let asked = 0;
  const terminal: Terminal = {
    interactive,
    colors: false,
    unicode: false,
    write: () => {
      asked += 1;
    },
    keys: async function* () {
      yield* keys;
    },
  };
  return {
    terminal,
    get asked() {
      return asked;
    },
  };
}

const table: RouteTable = {
  reset: {
    argv: loader(() => (
      <Argv>
        <Arg name="target" type="string" />
      </Argv>
    )),
    cmd: loader(async () => (
      <Line>
        {(await confirm('Reset?', { default: false })) ? 'reset' : 'kept'}
      </Line>
    )),
  },
  plain: {
    cmd: loader(() => <Line>plain</Line>),
  },
  positional: {
    argv: loader(() => (
      <Argv>
        <Arg name="yes" type="string" />
      </Argv>
    )),
    cmd: loader(async () => (
      <Line>{String(await confirm('Sure?', { default: false }))}</Line>
    )),
  },
};

async function invoke(argv: string[], terminal: Terminal) {
  const stdout = recorder();
  const stderr = recorder();
  const code = await run(table, {
    argv,
    program: 'cli',
    env: {},
    targets: { stdout, stderr },
    terminal,
  });
  return { code, stdout: stdout.text, stderr: stderr.text };
}

describe('--yes', () => {
  test('端末があっても聞かずに true。default より強い', async () => {
    const tty = scripted(['n']);
    const result = await invoke(['reset', '--yes'], tty.terminal);
    expect(result).toMatchObject({ code: 0, stdout: 'reset\n' });
    expect(tty.asked).toBe(0);
  });

  test('パイプの中でも exit 2 にならずに通る', async () => {
    const result = await invoke(
      ['reset', '--yes'],
      scripted([], false).terminal
    );
    expect(result).toMatchObject({ code: 0, stdout: 'reset\n' });
  });

  test('付けなければ今までどおり聞く。端末が無ければ --yes を示して exit 2', async () => {
    expect((await invoke(['reset'], scripted(['n']).terminal)).stdout).toBe(
      'kept\n'
    );
    const piped = await invoke(['reset'], scripted([], false).terminal);
    expect(piped.code).toBe(2);
    expect(piped.stderr).toContain('--yes');
  });

  test('-- の後ろは位置引数で、確認を飛ばさない', async () => {
    const tty = scripted(['n']);
    const result = await invoke(['reset', '--', '--yes'], tty.terminal);
    expect(result.stdout).toBe('kept\n');
    expect(tty.asked).toBeGreaterThan(0);
  });

  test('前の実行の --yes は次の実行に残らない', async () => {
    await invoke(['reset', '--yes'], scripted([], false).terminal);
    const next = await invoke(['reset'], scripted([], false).terminal);
    expect(next.code).toBe(2);
  });

  test('confirm() を呼ばないコマンドに付けても害は無い', async () => {
    const result = await invoke(['plain', '--yes'], scripted([]).terminal);
    expect(result).toMatchObject({ code: 0, stdout: 'plain\n' });
  });

  test('argv.tsx で --yes を宣言することはできない', async () => {
    const declared: RouteTable = {
      go: {
        argv: loader(() => (
          <Argv>
            <Option name="yes" type="boolean" />
          </Argv>
        )),
        cmd: loader(() => <Line>go</Line>),
      },
    };
    const stderr = recorder();
    const code = await run(declared, {
      argv: ['go'],
      program: 'cli',
      env: {},
      targets: { stdout: recorder(), stderr },
    });
    expect(code).not.toBe(0);
    expect(stderr.text).toContain('"--yes" is reserved');
  });
});

type Message = Record<string, unknown> & {
  id?: unknown;
  method?: string;
  result?: Record<string, unknown>;
};

/** リクエストを全部流して、応答を集める。elicitation が来たら `answer` で答える */
async function converse(
  requests: Message[],
  answer: (request: Message) => Message
) {
  const inbox: string[] = [];
  let wake: (() => void) | undefined;
  let closed = false;
  const push = (message: Message) => {
    inbox.push(`${JSON.stringify(message)}\n`);
    wake?.();
  };
  const input = (async function* () {
    while (true) {
      if (inbox.length > 0) {
        yield inbox.shift() as string;
        continue;
      }
      if (closed) return;
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
      wake = undefined;
    }
  })();
  const lastId = requests.findLast((request) => request.id !== undefined)?.id;
  const received: Message[] = [];
  const stdout = {
    write: (chunk: string) => {
      for (const line of chunk.split('\n')) {
        if (line === '') continue;
        const message = JSON.parse(line) as Message;
        received.push(message);
        if (message.method === 'elicitation/create') push(answer(message));
        else if (message.id === lastId) {
          closed = true;
          wake?.();
        }
      }
    },
  };
  for (const request of requests) push(request);
  await run(table, {
    argv: ['__mcp'],
    env: {},
    program: 'cli',
    targets: { stdout, stderr: { write: () => {} } },
    stdin: { isTTY: false, read: async () => '', stream: () => input },
  });
  return received;
}

function initialize(capabilities: Record<string, unknown>): Message {
  return {
    jsonrpc: '2.0',
    id: 'init',
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities,
      clientInfo: { name: 'test', version: '0' },
    },
  };
}

const list: Message = { jsonrpc: '2.0', id: 'list', method: 'tools/list' };

function call(id: number, name: string, args: Record<string, unknown>) {
  return {
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: args },
  };
}

function resultOf(received: Message[], id: unknown) {
  return received.find(
    (message) => message.id === id && message.method === undefined
  )?.result;
}

function textOf(result: Record<string, unknown> | undefined): string {
  return (result?.content as { text: string }[] | undefined)?.[0]?.text ?? '';
}

function propertiesOf(received: Message[], tool: string) {
  const tools = resultOf(received, 'list')?.tools as {
    name: string;
    inputSchema: { properties?: Record<string, unknown> };
  }[];
  return tools.find((entry) => entry.name === tool)?.inputSchema.properties;
}

const refuse = (): Message => {
  throw new Error('must not be asked');
};

describe('MCP の下の --yes', () => {
  test('elicitation を名乗らないホストには yes を出し、渡せば通る', async () => {
    const received = await converse(
      [initialize({}), list, call(1, 'reset', { yes: true })],
      refuse
    );
    expect(propertiesOf(received, 'reset')).toHaveProperty('yes');
    expect(propertiesOf(received, 'plain')).toHaveProperty('yes');
    expect(resultOf(received, 1)?.isError).toBeUndefined();
    expect(textOf(resultOf(received, 1))).toBe('reset');
  });

  test('yes: false や省略なら、今までどおり exit 2', async () => {
    const received = await converse(
      [initialize({}), call(1, 'reset', { yes: false }), call(2, 'reset', {})],
      refuse
    );
    expect(textOf(resultOf(received, 1))).toContain('needs a terminal');
    expect(textOf(resultOf(received, 2))).toContain('needs a terminal');
  });

  test('boolean でない yes は引数の誤り', async () => {
    const received = await converse(
      [initialize({}), call(1, 'reset', { yes: 'true' })],
      refuse
    );
    expect(resultOf(received, 1)?.isError).toBe(true);
    expect(textOf(resultOf(received, 1))).toContain('must be a boolean');
  });

  test('elicitation を名乗ったホストには出さず、渡されても断る', async () => {
    const received = await converse(
      [initialize({ elicitation: {} }), list, call(1, 'reset', { yes: true })],
      refuse
    );
    expect(propertiesOf(received, 'reset')).not.toHaveProperty('yes');
    expect(resultOf(received, 1)?.isError).toBe(true);
    expect(textOf(resultOf(received, 1))).toContain('Unknown argument: yes');
  });

  test('elicitation の下では、位置引数の "--yes" で確認を飛ばせない', async () => {
    const received = await converse(
      [initialize({ elicitation: {} }), call(1, 'reset', { target: '--yes' })],
      (request) => ({
        jsonrpc: '2.0',
        id: request.id,
        result: { action: 'accept', content: { value: false } },
      })
    );
    expect(
      received.some((message) => message.method === 'elicitation/create')
    ).toBe(true);
    expect(textOf(resultOf(received, 1))).toBe('kept');
  });

  test('位置引数が yes という名前なら、そちらを優先して --yes は出さない', async () => {
    const received = await converse(
      [initialize({}), list, call(1, 'positional', { yes: 'please' })],
      refuse
    );
    expect(propertiesOf(received, 'positional')?.yes).toEqual({
      type: 'string',
    });
    expect(textOf(resultOf(received, 1))).toContain('needs a terminal');
  });

  test('前の呼び出しの yes は次の呼び出しに残らない', async () => {
    const received = await converse(
      [initialize({}), call(1, 'reset', { yes: true }), call(2, 'reset', {})],
      refuse
    );
    expect(textOf(resultOf(received, 1))).toBe('reset');
    expect(textOf(resultOf(received, 2))).toContain('needs a terminal');
  });
});
