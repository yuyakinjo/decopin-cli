/**
 * `decopin docs` — app/ からドキュメントを組み立てて出す (Issue #3)。
 *
 * 既定は標準出力。書き先を決めるのは使う側なので、`--out` を渡したときだけ
 * ファイルに書く。書いたことは stderr に出す — 標準出力はドキュメントの
 * ためのものなので、パイプの中身を汚さない。
 *
 * 形式は `--format` で選ぶ (ADR 61)。既定は Markdown。`--out` の拡張子から
 * 推し量ることはしない — 同じ打ち方で中身の形が変わると、読む側が壊れる
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { writeChunk } from '../../core/renderer/writer.ts';
import { EXIT_CODE } from '../../core/runtime/exit.ts';
import { hasFlag, optionValue, type Usage } from '../argv.ts';
import { documentApp, renderJson } from './document.ts';

export const usage: Usage = {
  args: '[--format markdown|json] [--out <file>]',
  summary:
    'write documentation for every command in app/\n(runs the examples declared in example.tsx)',
};

const FORMATS = ['markdown', 'json'] as const;
type Format = (typeof FORMATS)[number];

function isFormat(value: string): value is Format {
  return (FORMATS as readonly string[]).includes(value);
}

export default async function run(argv: string[]): Promise<number> {
  const format = optionValue(argv, '--format') ?? 'markdown';
  // 例を走らせる前に断る。走らせてから断ると副作用だけが残る
  if (!isFormat(format)) {
    writeChunk(
      process.stderr,
      `[decopin] Unknown format "${format}" (expected ${FORMATS.join(' or ')})\n`
    );
    return EXIT_CODE.usage;
  }

  const out = optionValue(argv, '--out');
  const result = await documentApp({
    appDir: optionValue(argv, '--app'),
    // ドキュメントは dist/ を汚さない場所に組み立てる
    outDir: optionValue(argv, '--dist') ?? '.decopin/docs',
    workDir: optionValue(argv, '--work'),
    run: !hasFlag(argv, '--no-run'),
  });
  const body = format === 'json' ? renderJson(result) : result.markdown;

  if (out === undefined) {
    writeChunk(process.stdout, body);
    return EXIT_CODE.success;
  }
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, body);
  // 失敗した例は文書にも残るが、書いた直後にも言う。生成が通ったことと
  // 例が通ったことを混ぜない
  const failed = result.commands.flatMap((command) =>
    command.runs.filter((run) => !run.skipped && run.exitCode !== 0)
  ).length;
  const note = failed === 0 ? '' : `, ${failed} failing example(s)`;
  writeChunk(
    process.stderr,
    `[decopin] Wrote ${out} (${result.commands.length} command(s)${note})\n`
  );
  return EXIT_CODE.success;
}
