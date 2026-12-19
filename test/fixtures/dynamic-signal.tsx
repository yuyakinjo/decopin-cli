/**
 * シグナルでのカーソル復元 (ADR 22) を外から検証するための子プロセス。
 * 永遠に終わらない島を TTY として描き続け、親が SIGTERM を送る。
 */
import { Dynamic, Line, present } from 'decopin-cli';

async function* forever() {
  yield 'running';
  // 決して解決しない Promise だけではイベントループが空になり、Bun は
  // 未解決の top-level await として終了コード 13 で自分から抜ける。
  // 親の SIGTERM と競合して落ちたり通ったりするので、タイマーで生かしておく
  // (実際の source も I/O やタイマーを待つのでループは空にならない)
  await new Promise(() => setInterval(() => {}, 60_000));
}

await present(
  <Dynamic source={forever()}>{(value) => <Line>{value}</Line>}</Dynamic>,
  {
    isTTY: { stdout: false, stderr: true },
    env: { NO_COLOR: '1' },
    columns: 40,
  }
);
