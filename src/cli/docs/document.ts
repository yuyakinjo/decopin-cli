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
 * ここは中身を集めるだけで、書き方は持たない。Markdown・端末・HTML・JSON の
 * どれで書くかは render/ が決める。形式ごとに集め直すと、例を形式の数だけ
 * 走らせることになり、形式の間で中身がずれる余地もできる。
 *
 * 出力を載せるために例を**実際に実行する**。走らせるのは `example.tsx` で
 * 宣言された例だけで、宣言のないコマンドには触らない。ドキュメントを作る
 * だけで副作用が起きると、読むことが危険になる。
 */
import { resolve } from 'node:path';

import { build } from '../../core/build/index.ts';
import type { BuildOptions } from '../../core/build/index.ts';
import type { Route } from '../../core/build/scanner.ts';
import { loadArgvSpec } from '../../features/conventions/argv/runtime.ts';
import type { ArgvSpec } from '../../features/conventions/argv/spec.ts';
import { loadExamples } from '../../features/conventions/example/runtime.ts';
import type { CommandExample } from '../../features/conventions/example/runtime.ts';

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
    description: example.description,
    output: `${stdout}${stderr}`,
    exitCode,
    skipped: false,
  };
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
          : {
              command: [
                built.program,
                ...(route.name === '' ? [] : route.name.split('/')),
                ...example.args,
              ].join(' '),
              description: example.description,
              output: '',
              exitCode: 0,
              skipped: true,
            }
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
