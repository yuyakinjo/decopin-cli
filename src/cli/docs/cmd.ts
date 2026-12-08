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
import { findOption, hasFlag, optionValue, type Usage } from '../argv.ts';
import { documentApp, renderJson } from './document.ts';

export const usage: Usage = {
  args: '[--format markdown|json] [--out <file>]',
  summary:
    'write documentation for every command in app/\n(runs the examples declared in example.tsx)',
};

const FORMATS = ['markdown', 'json'] as const;
type Format = (typeof FORMATS)[number];

/** 次の語を値として取るオプション。値の位置にある `--format` は旗ではない */
const VALUE_OPTIONS = ['--app', '--dist', '--work', '--out', '--format'];

/** 標準出力に書く console のメソッド。`trace` などはもともと stderr */
const STDOUT_METHODS = [
  'log',
  'info',
  'debug',
  'dir',
  'dirxml',
  'table',
] as const;

/**
 * app/ を読み込むあいだ、標準出力への書き込みを stderr に回す。
 *
 * argv.tsx や example.tsx の宣言はこのプロセスの中で評価される。そこでの
 * `console.log()` が標準出力に出ると、パイプ先が受け取る文書 (JSON なら
 * `JSON.parse`) を壊す。標準出力は文書だけのもの。Bun の console は
 * `process.stdout.write` を通らないので、両方を差し替える
 */
async function withStdoutOnStderr<T>(work: () => Promise<T>): Promise<T> {
  const methods = STDOUT_METHODS.map((name) => [name, console[name]] as const);
  const write = process.stdout.write;
  for (const name of STDOUT_METHODS) {
    console[name] = (...data: unknown[]) => console.error(...data);
  }
  process.stdout.write = ((chunk: string | Uint8Array) => {
    writeChunk(
      process.stderr,
      typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk)
    );
    return true;
  }) as typeof write;
  try {
    return await work();
  } finally {
    for (const [name, method] of methods) {
      (console as unknown as Record<string, unknown>)[name] = method;
    }
    process.stdout.write = write;
  }
}

function isFormat(value: string): value is Format {
  return (FORMATS as readonly string[]).includes(value);
}

export default async function run(argv: string[]): Promise<number> {
  // 例を走らせる前に断る。走らせてから断ると副作用だけが残る。
  // 既定に倒すのは --format が無いときだけ。値を書き忘れた --format を
  // 既定で受けると、JSON を待つ側に黙って Markdown が渡る
  // ほかのオプションの値 (`--out --format` の `--format`) は旗に数えない
  const given = findOption(argv, '--format', VALUE_OPTIONS);
  const value = given?.value;
  if (given !== undefined && (value === undefined || value.startsWith('-'))) {
    writeChunk(
      process.stderr,
      `[decopin] --format needs a value (${FORMATS.join(' or ')})\n`
    );
    return EXIT_CODE.usage;
  }
  const format = value ?? 'markdown';
  if (!isFormat(format)) {
    writeChunk(
      process.stderr,
      `[decopin] Unknown format "${format}" (expected ${FORMATS.join(' or ')})\n`
    );
    return EXIT_CODE.usage;
  }

  const out = optionValue(argv, '--out');
  const result = await withStdoutOnStderr(() =>
    documentApp({
      appDir: optionValue(argv, '--app'),
      // ドキュメントは dist/ を汚さない場所に組み立てる
      outDir: optionValue(argv, '--dist') ?? '.decopin/docs',
      workDir: optionValue(argv, '--work'),
      run: !hasFlag(argv, '--no-run'),
    })
  );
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
