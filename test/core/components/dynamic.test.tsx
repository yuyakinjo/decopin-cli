/**
 * `withResult` (src/core/components/dynamic.ts)。
 *
 * generator の return 値が Promise で受け取れること、島より後ろに置いた
 * Promise が島の決着後に stdout へ流れること、失敗時に reject しない
 * (エラーを二重にしない) ことを見る
 */
import { describe, expect, test } from 'bun:test';

import { Dynamic, Exit, Line, present, withResult } from 'decopin-cli';
import type { PresentOptions } from 'decopin-cli';

/** fd をまたいだ書き込み順を 1 本のログで記録する */
function channels() {
  const log: string[] = [];
  const target = (fd: 'out' | 'err') => ({
    write: (chunk: string) => log.push(`${fd}:${chunk}`),
  });
  return { log, stdout: target('out'), stderr: target('err') };
}

function options(io: ReturnType<typeof channels>): PresentOptions {
  return {
    env: { NO_COLOR: '1' },
    targets: { stdout: io.stdout, stderr: io.stderr },
    isTTY: { stdout: false, stderr: false },
    columns: 40,
  };
}

interface Release {
  version: string;
}

async function* deploy(): AsyncGenerator<string, Release> {
  yield 'building';
  yield 'pushing';
  return { version: 'v1.4.0' };
}

describe('withResult', () => {
  test('途中の値はそのまま流し、尽きたら return 値で解決する', async () => {
    const [source, result] = withResult(deploy());
    const seen: string[] = [];
    for await (const value of source(new AbortController().signal)) {
      seen.push(value);
    }
    expect(seen).toEqual(['building', 'pushing']);
    expect(await result).toEqual({ version: 'v1.4.0' });
  });

  test('関数の source には島の AbortSignal を渡す', async () => {
    let received: AbortSignal | undefined;
    const [source, result] = withResult(async function* (signal) {
      received = signal;
      yield 'working';
      return 42;
    });
    const io = channels();
    await present(
      <>
        <Dynamic source={source}>{(v) => <Line>{v}</Line>}</Dynamic>
        {result.then((n) => (
          <Line>got {n}</Line>
        ))}
      </>,
      options(io)
    );
    expect(received).toBeInstanceOf(AbortSignal);
    expect(io.log).toEqual(['err:working\n', 'out:got 42\n']);
  });

  test('島より後ろの Promise は島の決着後に stdout へ流れる', async () => {
    const [source, release] = withResult(deploy());
    const io = channels();
    await present(
      <>
        <Line>deploy started</Line>
        <Dynamic source={source}>{(step) => <Line>{step}</Line>}</Dynamic>
        {release.then((r) => (
          <Line>released {r.version}</Line>
        ))}
      </>,
      options(io)
    );
    expect(io.log).toEqual([
      'out:deploy started\n',
      'err:pushing\n',
      'out:released v1.4.0\n',
    ]);
  });

  test('結果から <Exit> を返せる', async () => {
    const [source, result] = withResult(async function* () {
      yield 'checking';
      return { ok: false };
    });
    const io = channels();
    const code = await present(
      <>
        <Dynamic source={source}>{(v) => <Line>{v}</Line>}</Dynamic>
        {result.then((r) => (r.ok ? null : <Exit code={1} />))}
      </>,
      options(io)
    );
    expect(code).toBe(1);
  });

  test('source が throw したら島のエラーだけが伝わり、後ろは描かない', async () => {
    const rejections: unknown[] = [];
    const onRejection = (reason: unknown) => rejections.push(reason);
    process.on('unhandledRejection', onRejection);
    try {
      const [source, release] = withResult(async function* (): AsyncGenerator<
        string,
        Release
      > {
        yield 'building';
        throw new Error('boom');
      });
      const io = channels();
      await expect(
        present(
          <>
            <Dynamic source={source}>{(step) => <Line>{step}</Line>}</Dynamic>
            {release.then((r) => (
              <Line>released {r.version}</Line>
            ))}
          </>,
          options(io)
        )
      ).rejects.toThrow('boom');
      // 派生の Promise が reject されていれば次のタスクまでに届く
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(io.log.some((entry) => entry.startsWith('out:'))).toBe(false);
      expect(rejections).toEqual([]);
    } finally {
      process.removeListener('unhandledRejection', onRejection);
    }
  });
});
