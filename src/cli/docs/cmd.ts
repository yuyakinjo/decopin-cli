/**
 * `decopin docs` — app/ からドキュメントを組み立てて出す (Issue #3)。
 *
 * 形式は `--format` で選ぶ (md / text / html / json)。既定は md のまま —
 * 形式を足す前から `decopin docs > DOCS.md` と打っていた人の出力を変えない。
 *
 * 既定は標準出力。書き先を決めるのは使う側なので、`--out` を渡したときだけ
 * ファイルに書く。書いたことは stderr に出す — 標準出力はドキュメントの
 * ためのものなので、パイプの中身を汚さない
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { writeChunk } from '../../core/renderer/writer.ts';
import { EXIT_CODE } from '../../core/runtime/exit.ts';
import { hasFlag, optionValue, type Usage } from '../argv.ts';
import { documentApp } from './document.ts';
import { DOCS_FORMATS, isDocsFormat, renderDocs } from './render/index.ts';

export const usage: Usage = {
  args: '[--format <fmt>] [--out <file>]',
  summary:
    'write documentation for every command in app/\n(runs the examples declared in example.tsx)',
};

export default async function run(argv: string[]): Promise<number> {
  const out = optionValue(argv, '--out');
  // 形式の誤りはビルドと例の実行より先に返す。待たせてから断らない
  const format = optionValue(argv, '--format') ?? 'md';
  if (!isDocsFormat(format)) {
    writeChunk(
      process.stderr,
      `Unknown format: ${format}. Use one of: ${DOCS_FORMATS.join(', ')}\n`
    );
    return EXIT_CODE.usage;
  }
  const result = await documentApp({
    appDir: optionValue(argv, '--app'),
    // ドキュメントは dist/ を汚さない場所に組み立てる
    outDir: optionValue(argv, '--dist') ?? '.decopin/docs',
    workDir: optionValue(argv, '--work'),
    run: !hasFlag(argv, '--no-run'),
  });

  const text = await renderDocs(result, format, {
    // ファイルに書く端末向けの文書に色の制御列を混ぜない。標準出力に出す
    // ときは、端末かどうか・NO_COLOR をレンダラーがいつもどおり見る
    text: out === undefined ? {} : { isTTY: { stdout: false } },
  });

  if (out === undefined) {
    writeChunk(process.stdout, text);
    return EXIT_CODE.success;
  }
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, text);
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
