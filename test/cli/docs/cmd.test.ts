/**
 * `decopin docs` の書き先と報告 (src/cli/docs/cmd.ts)。
 *
 * run() をプロセス内で呼び、標準出力・標準エラーへの書き込みを横取りする。
 * 見るのは cmd.ts が決めること — `--out` の有無で書き先を変えること、
 * 書き先の親ディレクトリを作ること、失敗した例の数を stderr で言うこと
 * (走らせなかった例は失敗に数えない)、`--format` で形式を選ぶこと。
 *
 * 生成される entry.ts が `import { run } from 'decopin-cli'` を含むので、
 * 作業場はリポジトリ配下に置く
 */
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import run from '../../../src/cli/docs/cmd.ts';
import { EXIT_CODE } from '../../../src/core/runtime/exit.ts';

let root: string;
let shared: string[];
let stdout: string[];
let stderr: string[];
let restore: (() => void)[];

beforeAll(async () => {
  root = await mkdtemp(join(process.cwd(), '.decopin-test-docs-cmd-'));
  const appDir = join(root, 'app');
  await mkdir(join(appDir, 'boom'), { recursive: true });
  // 例を走らせると必ず失敗するコマンド
  await writeFile(
    join(appDir, 'boom/cmd.tsx'),
    "export default function Command() {\n  throw new Error('boom');\n}\n"
  );
  await writeFile(
    join(appDir, 'boom/example.tsx'),
    `import type { CommandExample } from 'decopin-cli';

export default function Example(): CommandExample[] {
  return [{ args: [], description: 'always fails' }];
}
`
  );
  shared = [
    '--app',
    appDir,
    '--work',
    join(root, 'work'),
    '--dist',
    join(root, 'dist'),
  ];
});
afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

beforeEach(() => {
  stdout = [];
  stderr = [];
  const out = spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    stdout.push(String(chunk));
    return true;
  });
  const err = spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    stderr.push(String(chunk));
    return true;
  });
  restore = [() => out.mockRestore(), () => err.mockRestore()];
});
afterEach(() => {
  for (const undo of restore) undo();
});

describe('書き先', () => {
  test('--out が無ければ Markdown を標準出力にだけ出す', async () => {
    expect(await run(['docs', ...shared, '--no-run'])).toBe(EXIT_CODE.success);
    expect(stdout.join('')).toContain('## Commands');
    expect(stdout.join('')).toContain('_not run_');
    expect(stderr).toEqual([]);
  }, 60_000);

  test('--out があれば親ディレクトリを作って書き、標準出力は汚さない', async () => {
    await run(['docs', ...shared, '--no-run']);
    const printed = stdout.join('');
    stdout = [];

    const out = join(root, 'nested/deeper/commands.md');
    expect(await run(['docs', ...shared, '--no-run', '--out', out])).toBe(
      EXIT_CODE.success
    );
    expect(stdout).toEqual([]);
    expect(await Bun.file(out).text()).toBe(printed);
    // 走らせなかった例は失敗に数えない
    expect(stderr).toEqual([`[decopin] Wrote ${out} (1 command(s))\n`]);
  }, 60_000);
});

describe('形式 (ADR 61)', () => {
  test('--format json なら JSON を出し、--out にも同じものを書く', async () => {
    expect(await run(['docs', ...shared, '--no-run', '--format', 'json'])).toBe(
      EXIT_CODE.success
    );
    const printed = stdout.join('');
    const parsed = JSON.parse(printed) as { commands: { path: string[] }[] };
    expect(parsed.commands.map((command) => command.path)).toEqual([['boom']]);

    stdout = [];
    const out = join(root, 'commands.json');
    await run([
      'docs',
      ...shared,
      '--no-run',
      '--format',
      'json',
      '--out',
      out,
    ]);
    expect(stdout).toEqual([]);
    expect(await Bun.file(out).text()).toBe(printed);
  }, 60_000);

  test('--format markdown は既定と同じものを出す', async () => {
    await run(['docs', ...shared, '--no-run']);
    const fallback = stdout.join('');
    stdout = [];
    await run(['docs', ...shared, '--no-run', '--format', 'markdown']);
    expect(stdout.join('')).toBe(fallback);
  }, 60_000);

  test('知らない形式は例を走らせる前に exit 2 で断る', async () => {
    const out = join(root, 'never.xml');
    expect(
      await run(['docs', ...shared, '--format', 'xml', '--out', out])
    ).toBe(EXIT_CODE.usage);
    expect(stdout).toEqual([]);
    expect(stderr).toEqual([
      'Unknown format: xml. Use one of: md, text, html, json\n',
    ]);
    expect(await Bun.file(out).exists()).toBe(false);
  });

  test.each([
    ['末尾', ['--format']],
    ['次がオプション', ['--format', '--no-run']],
  ])('値の無い --format (%s) は既定に倒さず exit 2 で断る', async (_, tail) => {
    const out = join(root, 'never.md');
    expect(await run(['docs', ...shared, '--out', out, ...tail])).toBe(
      EXIT_CODE.usage
    );
    expect(stdout).toEqual([]);
    expect(stderr).toEqual([
      '[decopin] --format needs a value. Use one of: md, text, html, json\n',
    ]);
    expect(await Bun.file(out).exists()).toBe(false);
  });
});

describe('値の位置にある --format', () => {
  test('--out の値としての --format は形式の指定に数えない', async () => {
    const out = join(root, 'out-dir/--format');
    expect(await run(['docs', ...shared, '--no-run', '--out', out])).toBe(
      EXIT_CODE.success
    );
    // 既定の Markdown がその名前のファイルに書かれる
    expect(await Bun.file(out).text()).toContain('## Commands');

    stdout = [];
    stderr = [];
    const cwd = process.cwd();
    process.chdir(join(root, 'out-dir'));
    try {
      expect(
        await run(['docs', ...shared, '--no-run', '--out', '--format'])
      ).toBe(EXIT_CODE.success);
    } finally {
      process.chdir(cwd);
    }
    expect(stderr).toEqual(['[decopin] Wrote --format (1 command(s))\n']);
  }, 60_000);
});

describe('宣言の評価中のログ', () => {
  test('example.tsx の console.log は stderr に回り、標準出力の JSON を壊さない', async () => {
    // Bun の console は process.stdout.write を通らないので別プロセスで見る
    const appDir = join(root, 'noisy-app');
    await mkdir(join(appDir, 'hello'), { recursive: true });
    await writeFile(
      join(appDir, 'hello/cmd.tsx'),
      'export default function Command() {\n  return null;\n}\n'
    );
    await writeFile(
      join(appDir, 'hello/example.tsx'),
      `import type { CommandExample } from 'decopin-cli';

export default function Example(): CommandExample[] {
  console.log('noise from example');
  return [{ args: [] }];
}
`
    );
    const proc = Bun.spawn(
      [
        'bun',
        join(import.meta.dir, '../../../src/cli/bin.ts'),
        'docs',
        '--app',
        appDir,
        '--work',
        join(root, 'noisy-work'),
        '--dist',
        join(root, 'noisy-dist'),
        '--no-run',
        '--format',
        'json',
      ],
      { stdout: 'pipe', stderr: 'pipe' }
    );
    const [out, err, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(code).toBe(EXIT_CODE.success);
    const parsed = JSON.parse(out) as { commands: { path: string[] }[] };
    expect(parsed.commands.map((command) => command.path)).toEqual([['hello']]);
    expect(err).toContain('noise from example');
  }, 60_000);
});

describe('失敗した例の報告', () => {
  test('例が失敗しても 0 で終わり、失敗の数を stderr で言う', async () => {
    const out = join(root, 'ran.md');
    expect(await run(['docs', ...shared, '--out', out])).toBe(
      EXIT_CODE.success
    );
    expect(stderr).toEqual([
      `[decopin] Wrote ${out} (1 command(s), 1 failing example(s))\n`,
    ]);
    expect(await Bun.file(out).text()).toContain('**failed (exit');
  }, 60_000);
});

describe('--format', () => {
  test('知らない形式は、ビルドも例の実行もせずに exit 2 で断る', async () => {
    const work = join(root, 'never-built');
    expect(
      await run([
        'docs',
        '--app',
        join(root, 'app'),
        '--work',
        work,
        '--format',
        'xml',
      ])
    ).toBe(EXIT_CODE.usage);
    expect(stdout).toEqual([]);
    expect(stderr.join('')).toBe(
      'Unknown format: xml. Use one of: md, text, html, json\n'
    );
    // 断る前に組み立てていれば作業場ができている
    expect(await Bun.file(join(work, 'routes.ts')).exists()).toBe(false);
  });

  test('--format を省けば Markdown のまま (形式を足す前と同じ出力)', async () => {
    await run(['docs', ...shared, '--no-run']);
    const implicit = stdout.join('');
    stdout = [];
    await run(['docs', ...shared, '--no-run', '--format', 'md']);
    expect(stdout.join('')).toBe(implicit);
  }, 60_000);

  test('json と html は --out に書ける', async () => {
    const json = join(root, 'formats/commands.json');
    const html = join(root, 'formats/commands.html');
    await run([
      'docs',
      ...shared,
      '--no-run',
      '--format',
      'json',
      '--out',
      json,
    ]);
    await run([
      'docs',
      ...shared,
      '--no-run',
      '--format',
      'html',
      '--out',
      html,
    ]);
    const parsed = JSON.parse(await Bun.file(json).text()) as {
      commands: { path: string[] }[];
    };
    expect(parsed.commands.map((command) => command.path)).toEqual([['boom']]);
    expect(await Bun.file(html).text()).toStartWith('<!DOCTYPE html>');
  }, 60_000);

  test('text を --out に書くときは色の制御列を混ぜない', async () => {
    const out = join(root, 'formats/commands.txt');
    await run([
      'docs',
      ...shared,
      '--no-run',
      '--format',
      'text',
      '--out',
      out,
    ]);
    const text = await Bun.file(out).text();
    expect(text).toContain('Usage: decopin-cli boom');
    expect(text).not.toContain('\u001b');
  }, 60_000);
});
