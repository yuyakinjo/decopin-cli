/**
 * `decopin docs --format text` (src/cli/docs/render/text.tsx)。
 *
 * 端末で読む形。コマンドの節が `--help` と同じであること、色が端末にだけ
 * 付くこと、例の出力の制御文字が読む人の端末を動かさないことを見る
 */
import { describe, expect, test } from 'bun:test';

import { renderText } from '../../../../src/cli/docs/render/text.tsx';
import { render } from '../../../../src/core/renderer/render.ts';
import { Help } from '../../../../src/features/conventions/help/runtime.tsx';
import { RESULT } from './fixture.ts';

const PLAIN = { isTTY: { stdout: false }, env: {} };
const ESC = '\u001b';

describe('コマンドの節は --help と同じものを出す', () => {
  test('<Help> の出力がそのまま入る', async () => {
    const text = await renderText(RESULT, PLAIN);
    const hello = RESULT.commands[0];
    if (hello === undefined) throw new Error('fixture has no hello');
    const help = await render(
      Help({ program: 'cli', command: hello.name, spec: hello.spec }),
      PLAIN
    );
    expect(text).toContain(help.stdout);
    expect(text).toContain('cli user list');
    expect(text).not.toContain('secret');
  });
});

describe('例は打った行・失敗・走らせなかったことを書き分ける', () => {
  test('失敗は終了コードを、走らせなかった例はそう書く', async () => {
    const text = await renderText(RESULT, PLAIN);
    expect(text).toContain('  # Greets the world.\n  $ cli hello\n');
    expect(text).toContain('failed (exit 2)');
    expect(text).toContain('  $ cli user list --all\n  (not run)\n');
  });

  test('例の出力の制御文字は見える表記にする', async () => {
    const text = await renderText(RESULT, PLAIN);
    expect(text).not.toContain(ESC);
    expect(text).toContain('<b>hello</b>, world\\x1b[31m');
  });
});

describe('色は端末に出すときだけ付く', () => {
  test('端末なら色が付き、NO_COLOR なら付かない', async () => {
    const tty = { isTTY: { stdout: true }, env: {} };
    expect(await renderText(RESULT, tty)).toContain(ESC);
    expect(
      await renderText(RESULT, { ...tty, env: { NO_COLOR: '1' } })
    ).not.toContain(ESC);
  });

  test('行末に空白を残さない', async () => {
    const text = await renderText(RESULT, PLAIN);
    expect(text.split('\n').filter((line) => line.endsWith(' '))).toEqual([]);
  });
});
