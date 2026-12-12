/**
 * MCP の下の choose() / ask() / confirm() は elicitation で人に聞く (ADR 59)。
 *
 * ホストが `capabilities.elicitation` を名乗ったときだけ聞き、名乗らなければ
 * 今までどおり exit 2 (ADR 36)。答えを待つ間も入力を読み続け、ツールは
 * 1 つずつ走らせる。
 */
import { describe, expect, test } from 'bun:test';

import { ask, choose, confirm, run } from 'decopin-cli';
import type { RouteTable } from 'decopin-cli';

function loader(value: unknown) {
  return async () => ({ default: value });
}

type Message = Record<string, unknown> & {
  id?: unknown;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
};

/**
 * ホストの役。リクエストを流し、サーバから elicitation が来たら `answer`
 * で答える。最後のリクエストへの応答が届いたら入力を閉じる
 */
async function converse(
  table: RouteTable,
  requests: Message[],
  answer: (request: Message) => Message | Message[] | undefined
) {
  const inbox: string[] = [];
  let wake: (() => void) | undefined;
  let closed = false;
  const push = (message: Message) => {
    inbox.push(`${JSON.stringify(message)}\n`);
    wake?.();
  };
  const close = () => {
    closed = true;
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
        if (message.method === 'elicitation/create') {
          const reply = answer(message);
          for (const next of [reply ?? []].flat()) push(next);
        } else if (message.id === lastId) {
          close();
        }
      }
    },
  };

  for (const request of requests) push(request);
  const code = await run(table, {
    argv: ['__mcp'],
    env: {},
    program: 'cli',
    targets: { stdout, stderr: { write: () => {} } },
    stdin: { isTTY: false, read: async () => '', stream: () => input },
  });
  return { code, received };
}

function initialize(
  capabilities: Record<string, unknown>,
  version = '2025-06-18'
): Message {
  return {
    jsonrpc: '2.0',
    id: 'init',
    method: 'initialize',
    params: {
      protocolVersion: version,
      capabilities,
      clientInfo: { name: 'test', version: '0' },
    },
  };
}

function call(id: number, name: string): Message {
  return {
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: {} },
  };
}

function accept(request: Message, value: unknown): Message {
  return {
    jsonrpc: '2.0',
    id: request.id,
    result: { action: 'accept', content: { value } },
  };
}

function reply(request: Message, action: 'decline' | 'cancel'): Message {
  return { jsonrpc: '2.0', id: request.id, result: { action } };
}

function resultOf(received: Message[], id: unknown) {
  return received.find(
    (message) => message.id === id && message.method === undefined
  );
}

function textOf(message: Message | undefined): string {
  const content = message?.result?.content as { text: string }[] | undefined;
  return content?.[0]?.text ?? '';
}

const table: RouteTable = {
  reset: {
    cmd: loader(async () =>
      (await confirm('Reset the staging DB?', { default: false }))
        ? 'reset'
        : 'kept'
    ),
  },
  pick: {
    cmd: loader(async () => {
      const target = await choose('Target?', ['web', 'api'] as const, {
        initial: 'api',
      });
      return `picked ${target}`;
    }),
  },
  port: {
    cmd: loader(async () => {
      const port = await ask('Local port?', {
        default: '8888',
        validate: (value) => (/^\d+$/.test(value) ? undefined : 'digits only'),
      });
      return `port ${port}`;
    }),
  },
  secret: {
    cmd: loader(async () => `token ${await ask('Token?', { secret: true })}`),
  },
  structured: {
    data: loader(async () => ({
      reset: await confirm('Reset the staging DB?'),
    })),
    cmd: loader(() => null),
  },
};

const ELICITATION = { elicitation: {} };

describe('ホストが elicitation を名乗ったときだけ人に聞く', () => {
  test('confirm() は boolean で聞き、答えを返す', async () => {
    const { received } = await converse(
      table,
      [initialize(ELICITATION), call(1, 'reset')],
      (request) => accept(request, true)
    );
    const asked = received.find((m) => m.method === 'elicitation/create');
    expect(asked?.params).toEqual({
      message: 'Reset the staging DB?',
      requestedSchema: {
        type: 'object',
        properties: { value: { type: 'boolean', default: false } },
        required: ['value'],
      },
    });
    expect(resultOf(received, 1)?.result?.isError).toBeUndefined();
    expect(textOf(resultOf(received, 1))).toBe('reset');
  });

  test('choose() は enum で聞き、initial を default にする', async () => {
    const { received } = await converse(
      table,
      [initialize(ELICITATION), call(1, 'pick')],
      (request) => accept(request, 'web')
    );
    const asked = received.find((m) => m.method === 'elicitation/create');
    expect(asked?.params?.requestedSchema).toEqual({
      type: 'object',
      properties: {
        value: { type: 'string', enum: ['web', 'api'], default: 'api' },
      },
      required: ['value'],
    });
    expect(textOf(resultOf(received, 1))).toBe('picked web');
  });

  test('choose() は候補に無い答えを受けない', async () => {
    const { received } = await converse(
      table,
      [initialize(ELICITATION), call(1, 'pick')],
      (request) => accept(request, 'db')
    );
    expect(resultOf(received, 1)?.result?.isError).toBe(true);
    expect(textOf(resultOf(received, 1))).toContain('unexpected value');
  });

  test('ask() は validate に弾かれたら、理由を添えて聞き直す', async () => {
    const answers = ['abc', ''];
    const { received } = await converse(
      table,
      [initialize(ELICITATION), call(1, 'port')],
      (request) => accept(request, answers.shift())
    );
    const asked = received.filter((m) => m.method === 'elicitation/create');
    expect(asked.map((m) => m.params?.message)).toEqual([
      'Local port?',
      'Local port?\ndigits only',
    ]);
    expect(asked[0]?.params?.requestedSchema).toEqual({
      type: 'object',
      properties: { value: { type: 'string', default: '8888' } },
      required: ['value'],
    });
    // 空の答えは default
    expect(textOf(resultOf(received, 1))).toBe('port 8888');
  });

  test('ask({ secret: true }) はフォームで求めず、exit 2 のまま', async () => {
    const { received } = await converse(
      table,
      [initialize(ELICITATION), call(1, 'secret')],
      () => {
        throw new Error('must not be asked');
      }
    );
    expect(received.some((m) => m.method === 'elicitation/create')).toBe(false);
    expect(resultOf(received, 1)?.result?.isError).toBe(true);
    expect(textOf(resultOf(received, 1))).toContain('needs a terminal');
  });

  test('名乗らなければ聞かずに exit 2 (ADR 36 のまま)', async () => {
    const { received } = await converse(
      table,
      [initialize({}), call(1, 'reset')],
      () => {
        throw new Error('must not be asked');
      }
    );
    expect(received.some((m) => m.method === 'elicitation/create')).toBe(false);
    expect(textOf(resultOf(received, 1))).toContain('needs a terminal');
  });

  test('url だけを名乗ったホストにはフォームで聞かない', async () => {
    const { received } = await converse(
      table,
      [
        initialize({ elicitation: { url: {} } }, '2025-11-25'),
        call(1, 'reset'),
      ],
      () => {
        throw new Error('must not be asked');
      }
    );
    expect(received.some((m) => m.method === 'elicitation/create')).toBe(false);
  });

  test('2025-03-26 の版では名乗っても聞かない', async () => {
    const { received } = await converse(
      table,
      [initialize(ELICITATION, '2025-03-26'), call(1, 'reset')],
      () => {
        throw new Error('must not be asked');
      }
    );
    expect(received.some((m) => m.method === 'elicitation/create')).toBe(false);
  });

  test('ホストが要求を受けなければ、端末が無いときと同じ exit 2', async () => {
    const { received } = await converse(
      table,
      [initialize(ELICITATION), call(1, 'reset')],
      (request) => ({
        jsonrpc: '2.0',
        id: request.id,
        error: { code: -32601, message: 'Method not found' },
      })
    );
    const text = textOf(resultOf(received, 1));
    expect(text).toContain('needs a terminal');
    // このホストには yes を出していないので、--yes を示さない (ADR 62)
    expect(text).not.toContain('--yes');
  });
});

describe('断られたら declined', () => {
  test('decline は「いいえ」ではなく declined で返す', async () => {
    const { received } = await converse(
      table,
      [initialize(ELICITATION), call(1, 'structured')],
      (request) => reply(request, 'decline')
    );
    const result = resultOf(received, 1)?.result;
    expect(result?.isError).toBe(true);
    const payload = JSON.parse(textOf(resultOf(received, 1))) as {
      error: { code: string; exitCode: number; message: string };
    };
    expect(payload.error.code).toBe('declined');
    expect(payload.error.exitCode).toBe(130);
    expect(payload.error.message).toContain('Reset the staging DB?');
  });

  test('cancel も declined', async () => {
    const { received } = await converse(
      table,
      [initialize(ELICITATION), call(1, 'structured')],
      (request) => reply(request, 'cancel')
    );
    const payload = JSON.parse(textOf(resultOf(received, 1))) as {
      error: { code: string };
    };
    expect(payload.error.code).toBe('declined');
  });

  test('知らない action は cancel に倒す (引数で渡せ、に落とさない)', async () => {
    const { received } = await converse(
      table,
      [initialize(ELICITATION), call(1, 'structured')],
      (request) => ({
        jsonrpc: '2.0',
        id: request.id,
        result: { action: 'maybe' },
      })
    );
    const payload = JSON.parse(textOf(resultOf(received, 1))) as {
      error: { code: string };
    };
    expect(payload.error.code).toBe('declined');
  });
});

describe('答えを待つ間も入力を読む', () => {
  test('待っている間の ping にはすぐ答え、次の呼び出しは後に回す', async () => {
    let first = true;
    const { received } = await converse(
      table,
      [initialize(ELICITATION), call(1, 'reset'), call(2, 'reset')],
      (request) => {
        if (!first) return accept(request, false);
        first = false;
        // 答える前に ping を挟む
        return [
          { jsonrpc: '2.0', id: 'ping', method: 'ping' },
          accept(request, true),
        ];
      }
    );
    const order = received
      .filter((m) => m.method === undefined)
      .map((m) => m.id);
    expect(order).toEqual(['init', 'ping', 1, 2]);
    expect(textOf(resultOf(received, 1))).toBe('reset');
    expect(textOf(resultOf(received, 2))).toBe('kept');
  });

  test('notifications/cancelled で待ちを打ち切り、その呼び出しには応答しない', async () => {
    const { received, code } = await converse(
      table,
      [initialize(ELICITATION), call(1, 'reset'), call(2, 'pick')],
      (request) => {
        if (request.params?.message === 'Target?')
          return accept(request, 'api');
        return {
          jsonrpc: '2.0',
          method: 'notifications/cancelled',
          params: { requestId: 1 },
        };
      }
    );
    expect(code).toBe(0);
    expect(resultOf(received, 1)).toBeUndefined();
    expect(textOf(resultOf(received, 2))).toBe('picked api');
  });

  test('入力が閉じたら、待っている問いは打ち切って終わる', async () => {
    const inbox = [
      `${JSON.stringify(initialize(ELICITATION))}\n`,
      `${JSON.stringify(call(1, 'reset'))}\n`,
    ];
    const received: Message[] = [];
    const code = await run(table, {
      argv: ['__mcp'],
      env: {},
      program: 'cli',
      targets: {
        stdout: {
          write: (chunk: string) => {
            for (const line of chunk.split('\n')) {
              if (line !== '') received.push(JSON.parse(line) as Message);
            }
          },
        },
        stderr: { write: () => {} },
      },
      stdin: {
        isTTY: false,
        read: async () => '',
        stream: async function* () {
          yield* inbox;
        },
      },
    });
    expect(code).toBe(0);
    expect(textOf(resultOf(received, 1))).toContain('declined');
  });
});
