/**
 * 未知のコマンドの表示 (test/contract/routing.test.tsx)。`app/not-found.tsx` で上書きできる。
 */
import { describe, expect, test } from 'bun:test';

import { Line, List, run, Text } from 'decopin-cli';
import type { NotFoundProps, RouteTable } from 'decopin-cli';

function recorder() {
  const chunks: string[] = [];
  return {
    write: (chunk: string) => chunks.push(chunk),
    get text() {
      return chunks.join('');
    },
  };
}

async function invoke(
  table: RouteTable,
  argv: string[],
  notFound?: () => Promise<unknown>
) {
  const stdout = recorder();
  const stderr = recorder();
  const code = await run(table, {
    argv,
    env: { NO_COLOR: '1' },
    program: 'cli',
    notFound,
    targets: { stdout, stderr },
  });
  return { code, stdout: stdout.text, stderr: stderr.text };
}

function loader(value: unknown, extra: Record<string, unknown> = {}) {
  return async () => ({ default: value, ...extra });
}

const table: RouteTable = {
  hello: { cmd: loader(() => <Line>hello</Line>) },
  'user/list': { cmd: loader(() => <Line>alice</Line>) },
};

describe('コマンド名が無い・間違っている・グループ止まりのときは、候補か一覧を stderr に出して exit 2', () => {
  test('候補があれば提案し、stderr + exit 2', async () => {
    const result = await invoke(table, ['helo']);
    expect(result.code).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('Unknown command: helo');
    expect(result.stderr).toContain('Did you mean: hello');
  });

  test('候補が無ければコマンド一覧を並べる', async () => {
    const result = await invoke(table, ['zzzzzz']);
    expect(result.stderr).toContain('Available commands: hello, user list');
  });

  test('グループの下の未知のコマンドも拾う', async () => {
    const result = await invoke(table, ['user', 'nope']);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Unknown command: user nope');
  });

  test('グループの下で遠い語は、候補ではなくそのグループの一覧を出す (ADR 58)', async () => {
    const result = await invoke(table, ['user', 'xxxx']);
    expect(result.code).toBe(2);
    expect(result.stderr).not.toContain('Did you mean');
    expect(result.stderr).toContain('Available commands: user list');
    expect(result.stderr).not.toContain('hello');
  });

  test('グループの下で近い語は、そのグループの中から提案する', async () => {
    const result = await invoke(table, ['user', 'lst']);
    expect(result.stderr).toContain('Did you mean: user list');
  });

  test('not-found.tsx にも、グループに絞った available が渡る', async () => {
    let received: NotFoundProps | undefined;
    await invoke(
      table,
      ['user', 'xxxx'],
      loader((props: NotFoundProps) => {
        received = props;
        return null;
      })
    );
    expect(received?.suggestion).toBeUndefined();
    expect(received?.available).toEqual(['user list']);
  });

  const view = ({
    requested,
    suggestion,
    available,
    program,
  }: NotFoundProps) => (
    <>
      <Line>
        <Text bold>{program}</Text>: no such command "{requested}"
      </Line>
      {suggestion === undefined ? (
        <List items={available} />
      ) : (
        <Line>try: {suggestion}</Line>
      )}
    </>
  );

  test('props を受け取って表示を差し替える', async () => {
    const result = await invoke(table, ['helo'], loader(view));
    expect(result.code).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('cli: no such command "helo"\ntry: hello\n');
  });

  test('候補が無い場合はコマンド名が空白区切りで渡る', async () => {
    const result = await invoke(table, ['zzzzzz'], loader(view));
    expect(result.stderr).toContain('- hello');
    expect(result.stderr).toContain('- user list');
  });

  test('失敗したら組み込みの表示に戻る', async () => {
    const result = await invoke(
      table,
      ['helo'],
      loader(() => {
        throw new Error('broken');
      })
    );
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Unknown command: helo');
  });

  test('コンポーネントを default export していなければ組み込みに戻る', async () => {
    const result = await invoke(table, ['helo'], loader(42));
    expect(result.stderr).toContain('Unknown command: helo');
  });

  test('<Stdout> を使えば stdout にも出せる (終了コードは 2 のまま)', async () => {
    const result = await invoke(
      table,
      ['helo'],
      loader(() => <Line>quiet</Line>)
    );
    expect(result.code).toBe(2);
    expect(result.stderr).toBe('quiet\n');
  });
});

/**
 * 未知のサブコマンドは、最も近いグループの not-found.tsx が受け持つ (ADR 57)。
 * Next.js ではルートの not-found だけが一致しない URL を受けるが、CLI では
 * グループごとに見せ方を変えられるほうを取った
 */
describe('グループの not-found.tsx', () => {
  const nested: RouteTable = {
    hello: { cmd: loader(() => <Line>hello</Line>) },
    'user/list': { cmd: loader(() => <Line>alice</Line>) },
    'user/admin/grant': { cmd: loader(() => <Line>granted</Line>) },
    'constructor/run': { cmd: loader(() => <Line>ran</Line>) },
  };
  const said =
    (who: string) =>
    ({ requested }: NotFoundProps) => <Line>{`${who}: ${requested}`}</Line>;

  async function invokeGroups(
    argv: string[],
    groupNotFounds: Record<string, () => Promise<unknown>>,
    { root = true }: { root?: boolean } = {}
  ) {
    const stderr = recorder();
    const code = await run(nested, {
      argv,
      env: { NO_COLOR: '1' },
      program: 'cli',
      notFound: root ? loader(said('root')) : undefined,
      groupNotFounds,
      targets: { stdout: recorder(), stderr },
    });
    return { code, stderr: stderr.text };
  }

  test('グループの下の未知の語は、そのグループの not-found.tsx が受け持つ', async () => {
    const result = await invokeGroups(['user', 'shwo'], {
      user: loader(said('user')),
    });
    expect(result.code).toBe(2);
    expect(result.stderr).toBe('user: user shwo\n');
  });

  test('深いグループに無ければ、親のグループへさかのぼる', async () => {
    const result = await invokeGroups(['user', 'admin', 'nope'], {
      user: loader(said('user')),
    });
    expect(result.stderr).toBe('user: user admin nope\n');
  });

  test('近いグループのほうが優先される', async () => {
    const result = await invokeGroups(['user', 'admin', 'nope'], {
      user: loader(said('user')),
      'user/admin': loader(said('admin')),
    });
    expect(result.stderr).toBe('admin: user admin nope\n');
  });

  test('グループに当たらない語は、ルートの not-found.tsx のまま', async () => {
    const result = await invokeGroups(['nope', 'user'], {
      user: loader(said('user')),
    });
    expect(result.stderr).toBe('root: nope user\n');
  });

  test('グループに無ければルートに落ち、ルートにも無ければ組み込み', async () => {
    expect((await invokeGroups(['user', 'shwo'], {})).stderr).toBe(
      'root: user shwo\n'
    );
    const builtIn = await invokeGroups(['user', 'shwo'], {}, { root: false });
    expect(builtIn.stderr).toContain('Unknown command: user shwo');
  });

  test('constructor のようなグループ名で Object.prototype を拾わない', async () => {
    const result = await invokeGroups(['constructor', 'x'], {});
    expect(result.stderr).toBe('root: constructor x\n');
  });
});
