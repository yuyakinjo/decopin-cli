/**
 * `app/` の構造から、読み物としてのドキュメントを組み立てる (Issue #3)。
 *
 * core ではなく cli に置いてある。argv・example・help の規約を読む以上、
 * core に置くと ADR 41「core は features を呼ばない」を破る。使うのは
 * `decopin docs` だけなので、cli/gen/generate.ts と同じ形にした。
 *
 * help との境界: help は**打っている人**が今このコマンドの呼び方を知るための
 * もので、1 コマンド分・その場限り。docs は**まだ打っていない人**が全体を
 * 見渡すためのもので、返ってくる出力まで含めて残る。
 *
 * ここは中身を集めるだけで、書き方は持たない。Markdown・端末・HTML のどれで
 * 書くかは render/ が決める。形式ごとに集め直すと、例を形式の数だけ
 * 走らせることになり、形式の間で中身がずれる余地もできる。JSON の形 (ADR 61)
 * だけは、読む側のプログラムが頼る契約なので、集めた中身の隣に置く。
 *
 * 出力を載せるために例を**実際に実行する**。走らせるのは `example.tsx` で
 * 宣言された例だけで、宣言のないコマンドには触らない。ドキュメントを作る
 * だけで副作用が起きると、読むことが危険になる。
 */
import { resolve } from 'node:path';

import { build } from '../../core/build/index.ts';
import type { BuildOptions } from '../../core/build/index.ts';
import type { Route } from '../../core/build/scanner.ts';
import { toJsonSchema } from '../../core/types/json-schema.ts';
import type { JsonSchema } from '../../core/types/json-schema.ts';
import { typeLabel } from '../../core/types/type-node.ts';
import { argValueSchema } from '../../features/conventions/argv/json-schema.ts';
import { loadArgvSpec } from '../../features/conventions/argv/runtime.ts';
import type {
  ArgSpec,
  ArgvSpec,
  OptionSpec,
} from '../../features/conventions/argv/spec.ts';
import { loadExamples } from '../../features/conventions/example/runtime.ts';
import type { CommandExample } from '../../features/conventions/example/runtime.ts';
import { displayName, usageLine, visibleOptions } from './render/shared.ts';

export interface DocsOptions extends BuildOptions {
  /**
   * 例を実行する。既定は true。
   *
   * false にすると使い方だけを出す。「実行結果は要らない」ではなく
   * 「今は走らせられない」場面 (オフライン、権限が無い) のための逃げ道
   */
  run?: boolean;
}

/** 例を 1 つ実行した結果 */
export interface ExampleRun {
  /** 打った行そのもの (`cli hello world`) */
  command: string;
  /** program の後ろに渡した引数。コマンド名を含む (`['hello', 'world']`) */
  args: string[];
  description?: string;
  /** stdout と stderr を打った順のまま。端末で見えるものと同じ */
  output: string;
  exitCode: number;
  /** 走らせていない (run: false、または宣言が無い) */
  skipped: boolean;
}

export interface CommandDoc {
  /** コマンド名。ルートコマンドは空文字 */
  name: string;
  description?: string;
  spec: ArgvSpec;
  /** example.tsx が宣言していた例。無ければ空 */
  examples: CommandExample[];
  runs: ExampleRun[];
}

export interface DocsResult {
  program: string;
  commands: CommandDoc[];
}

/** 規約ファイルを読む。パスはプロジェクトルートからの相対で来る */
function loader(
  file: string | undefined
): (() => Promise<unknown>) | undefined {
  if (file === undefined) return undefined;
  return () => import(resolve(file));
}

/** 走らせなかった例。打つはずだった行だけを持つ */
function skippedRun(
  program: string,
  name: string,
  example: CommandExample
): ExampleRun {
  const argv = [...(name === '' ? [] : name.split('/')), ...example.args];
  return {
    command: [program, ...argv].join(' '),
    args: argv,
    description: example.description,
    output: '',
    exitCode: 0,
    skipped: true,
  };
}

/** 例を 1 つ走らせる。失敗しても投げない — 失敗も載せるものだから */
async function runExample(
  bundle: string,
  program: string,
  name: string,
  example: CommandExample
): Promise<ExampleRun> {
  const argv = [...(name === '' ? [] : name.split('/')), ...example.args];
  const proc = Bun.spawn(['bun', bundle, ...argv], {
    stdout: 'pipe',
    stderr: 'pipe',
    env: { ...process.env, NO_COLOR: '1' },
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return {
    command: [program, ...argv].join(' '),
    args: argv,
    description: example.description,
    output: `${stdout}${stderr}`,
    exitCode,
    skipped: false,
  };
}

/**
 * `decopin docs --format json` の形 (ADR 61)。
 *
 * Markdown と同じ中身を、機械が読む形で出す。載せるものは Markdown と
 * 揃える — 隠したオプションは出さず、例は打った行と返ってきた出力を持つ。
 * 型は 2 通りで持つ: 人が読む名前 (`type`、help と同じ) と、検証に使える
 * JSON Schema (`schema`、MCP の inputSchema と同じ変換)
 */
export interface JsonDocument {
  program: string;
  commands: JsonCommand[];
}

export interface JsonCommand {
  /** 打つときの語。ルートコマンドは空配列 */
  path: string[];
  /** 見出しに出す名前 (`cli deploy`) */
  command: string;
  description?: string;
  /** Markdown の Usage と同じ 1 行 */
  usage: string;
  args: JsonArg[];
  options: JsonOption[];
  examples: JsonExample[];
}

export interface JsonArg {
  name: string;
  description?: string;
  required: boolean;
  variadic: boolean;
  default?: unknown;
  /** help と同じ型の名前。variadic なら 1 つ分の型 */
  type: string;
  /** 受け取る値の JSON Schema。variadic なら配列 */
  schema: JsonSchema;
}

export interface JsonOption {
  name: string;
  alias?: string;
  description?: string;
  required: boolean;
  default?: unknown;
  type: string;
  schema: JsonSchema;
}

/**
 * 例 1 つ。走らせなかった例は `ran: false` で、`exitCode` と `output` を
 * 持たない — 走らせていないものに 0 を書くと、成功に見えてしまう
 */
export interface JsonExample {
  /** 打った行そのもの */
  command: string;
  /** program の後ろに渡した引数。コマンド名を含む */
  args: string[];
  description?: string;
  ran: boolean;
  exitCode?: number;
  output?: string;
}

function jsonArg(arg: ArgSpec): JsonArg {
  return {
    name: arg.name,
    description: arg.description,
    required: arg.required,
    variadic: arg.variadic,
    default: arg.defaultValue,
    type: typeLabel(arg.type),
    schema: argValueSchema(arg),
  };
}

function jsonOption(option: OptionSpec): JsonOption {
  return {
    name: option.name,
    alias: option.alias,
    description: option.description,
    required: option.required,
    default: option.defaultValue,
    type: typeLabel(option.type),
    schema: toJsonSchema(option.type),
  };
}

function jsonExample(run: ExampleRun): JsonExample {
  const base = {
    command: run.command,
    args: run.args,
    description: run.description,
  };
  return run.skipped
    ? { ...base, ran: false }
    : { ...base, ran: true, exitCode: run.exitCode, output: run.output };
}

/** 組み立てた結果を JSON の文書にする。値が undefined の項目は出さない */
export function toJsonDocument(
  result: Pick<DocsResult, 'program' | 'commands'>
): JsonDocument {
  const { program } = result;
  return {
    program,
    commands: result.commands.map((doc) => ({
      path: doc.name === '' ? [] : doc.name.split('/'),
      command: displayName(program, doc.name),
      description: doc.description,
      usage: usageLine(program, doc.name, doc.spec),
      args: doc.spec.args.map(jsonArg),
      options: visibleOptions(doc.spec).map(jsonOption),
      examples: doc.runs.map(jsonExample),
    })),
  };
}

/** `--format json` で出す文字列。2 空白で字下げし、末尾は改行で終える */
export function renderJson(
  result: Pick<DocsResult, 'program' | 'commands'>
): string {
  return `${JSON.stringify(toJsonDocument(result), null, 2)}\n`;
}

/**
 * app/ を読み、必要なら例を実行して、ドキュメントの中身を集める。
 *
 * 例の実行はバンドルしたものを別プロセスで叩く。利用者が実際に打つ経路と
 * 同じものを通すためで、ここを in-process にすると「docs では動くのに
 * 打つと動かない」を作れてしまう
 */
export async function documentApp(
  options: DocsOptions = {}
): Promise<DocsResult> {
  const built = await build(options);
  const shouldRun = options.run ?? true;
  const routes = [...built.routes].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  );

  const commands: CommandDoc[] = [];
  for (const route of routes as Route[]) {
    const spec = await loadArgvSpec(loader(route.files.argv));
    const examples = await loadExamples(
      loader(route.files.example),
      route.files.example
    );
    const runs: ExampleRun[] = [];
    for (const example of examples) {
      runs.push(
        shouldRun
          ? await runExample(built.outPath, built.program, route.name, example)
          : skippedRun(built.program, route.name, example)
      );
    }
    commands.push({
      name: route.name,
      description: spec.description,
      spec,
      examples,
      runs,
    });
  }

  return { program: built.program, commands };
}
