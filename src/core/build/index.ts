/** scan → evaluate → check → emit → bundle をつなぐ (ADR 5) */
import { mkdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

import { unreachableRoutes } from '../../features/conventions/cmd/router.ts';
import {
  completionFileName,
  generateZshCompletion,
  resolveBinaryName,
} from '../../features/conventions/complete/build.ts';
import { createErrorChains } from '../../features/inherited/error/build.ts';
import { createLayoutChains } from '../../features/inherited/layout/build.ts';
import { createMiddlewareChains } from '../../features/inherited/middleware/build.ts';
import {
  createGroupNotFounds,
  createNotFoundChains,
} from '../../features/inherited/not-found/build.ts';
import { evaluateEnv } from '../../features/root-only/env/evaluate.ts';
import { assertToolNames } from '../runtime/mcp-names.ts';
import { annotateCommands, annotateDeclarations } from './annotate.ts';
import { bundle } from './bundler.ts';
import {
  checkDeprecations,
  checkPurity,
  checkTsConfig,
  deprecatedFileWarnings,
  stdinSchemaWarnings,
} from './checker.ts';
import type { Warning } from './checker.ts';
import { generateEntry, generateRoutes, loadedFiles } from './codegen.ts';
import { acceptsUnknown, analyzeEffects } from './effects.ts';
import type { EffectReport } from './effects.ts';
import { evaluateRoutes } from './evaluator.ts';
import type { EvaluatedRoute } from './evaluator.ts';
import { scan } from './scanner.ts';
import type { Route, ScanResult } from './scanner.ts';
import { generateTypes } from './type-emitter.ts';

export interface GenerateOptions {
  /** `app/` の位置 */
  appDir?: string;
  /** 生成物の置き場 */
  workDir?: string;
  /** help に出す実行ファイル名。省略時は package.json の name */
  program?: string;
  /**
   * 副作用の解析が諦めた (`unknown`) コマンドをビルドエラーにする (ADR 34)。
   * cmd.tsx が `export const unsafeEval = true` を持つコマンドは通す
   */
  strictEffects?: boolean;
  /**
   * 型注釈の無い cmd.tsx の props に `CmdProps<'<name>'>` を書き足す (ADR 44)。
   * ユーザーのソースを書き換えるので opt-in
   */
  annotate?: boolean;
}

export interface BuildOptions extends GenerateOptions {
  /** バンドルの出力先 */
  outDir?: string;
  outFile?: string;
  minify?: boolean;
}

export interface GenerateResult {
  routes: Route[];
  /** ルート直下にだけ置けるファイル。何が読まれたかを報告するために返す */
  rootFiles: ScanResult['rootFiles'];
  /** ディレクトリ → 継承されるファイル。どのコマンドに効くかは `dir` で引く */
  inherited: ScanResult['inherited'];
  evaluated: EvaluatedRoute[];
  /** 落とすほどではないが、たぶん意図と違うこと */
  warnings: Warning[];
  /** 生成したファイル */
  files: { routes: string; entry: string; types: string };
  /** help に出す名前 (解決済み) */
  program: string;
  /** 実際に打つコマンド名 (package.json の bin のキー)。補完とシェル関数が使う */
  bin: string;
  /** コマンド名 → 副作用の到達判定 (ADR 32) */
  effects: Map<string, EffectReport>;
  /** `annotate` で型注釈を書き足したファイル (ADR 44, 46)。無効なら空 */
  annotated: string[];
}

export interface BuildResult extends GenerateResult {
  outPath: string;
  bytes: number;
  /** zsh 補完シム (ADR 21) の出力先 */
  completionPath: string;
}

/**
 * 中身が変わらないなら書かない。
 *
 * `.decopin/` は型検査が読むファイルなので、内容が同じなのに書き直すと
 * 読んでいる側 (tsc やエディタ) が途中の状態を見る余地が生まれる。
 * `decopin dev` の watch でも無駄な更新が減る
 */
async function writeIfChanged(path: string, content: string): Promise<void> {
  const file = Bun.file(path);
  if ((await file.exists()) && (await file.text()) === content) return;
  await Bun.write(path, content);
}

/** help に出す名前は、既定でプロジェクトの package.json から取る */
async function readProgramName(): Promise<string> {
  try {
    const json = (await Bun.file('package.json').json()) as { name?: unknown };
    return typeof json.name === 'string' ? json.name : 'cli';
  } catch {
    return 'cli';
  }
}

/**
 * `.decopin/` を作る。バンドルはしないので `decopin dev` から何度でも呼べる。
 */
export async function generate(
  options: GenerateOptions = {}
): Promise<GenerateResult> {
  const appDir = options.appDir ?? 'app';
  const workDir = options.workDir ?? '.decopin';

  const { routes, rootFiles, inherited, helpFiles, deprecatedFiles } =
    await scan(appDir);
  if (routes.length === 0) {
    throw new Error(
      `No commands found in ${appDir}/. Create ${appDir}/<name>/cmd.tsx`
    );
  }

  // argv.tsx の誤りは 1 件目で止めず、全部まとめて報告する
  const { evaluated, problems } = await evaluateRoutes(routes);
  const env = await evaluateEnv(rootFiles.env);
  if (env.problem !== undefined) problems.push(env.problem);
  // `-` で始まるディレクトリはオプションと読まれ、親のコマンドが走る
  const unreachable = new Set(unreachableRoutes(routes.map((r) => r.name)));
  for (const route of routes) {
    if (!unreachable.has(route.name)) continue;
    problems.push({
      file: route.files.cmd as string,
      message:
        'a command directory cannot start with "-". It would be read as an option, ' +
        'so this command could never run. Rename the directory',
    });
  }
  if (problems.length > 0) {
    const detail = problems
      .map((problem) => `  ${problem.file}: ${problem.message}`)
      .join('\n');
    throw new Error(`Invalid declarations:\n${detail}`);
  }

  const declarationFiles = [
    ...routes.flatMap((route) =>
      [route.files.argv, route.files.stdin].filter(
        (file): file is string => file !== undefined
      )
    ),
    ...(rootFiles.env === undefined ? [] : [rootFiles.env]),
  ];

  const warnings = await checkTsConfig();
  warnings.push(
    // 宣言ファイルが実行時の状態に依存していないか (test/contract/argv-parsing.test.ts)
    ...(await checkPurity(declarationFiles)),
    // 非推奨のものを使っていないか (ADR 20)
    ...(await checkDeprecations(declarationFiles)),
    // 旧名の規約ファイル (command.tsx) を使っていないか (ADR 20)
    ...deprecatedFileWarnings(deprecatedFiles)
  );
  const program = options.program ?? (await readProgramName());
  assertToolNames(
    routes
      .filter((route) => route.files.shell === undefined)
      .map((route) => route.name),
    program
  );
  // 名前は help 用の program ではなく package.json の bin のキーから取る
  const bin = await resolveBinaryName(program);
  const files = {
    routes: join(workDir, 'routes.ts'),
    entry: join(workDir, 'entry.ts'),
    types: join(workDir, 'types.d.ts'),
  };

  const errorChains = createErrorChains(routes, inherited);
  const notFoundChains = createNotFoundChains(routes, inherited);
  const groupNotFounds = createGroupNotFounds(routes, inherited);
  const layoutChains = createLayoutChains(routes, inherited);
  const middlewareChains = createMiddlewareChains(routes, inherited);

  // 表 (routes.ts) に書くものと、副作用の入口は同じ元から作る
  const wiring = {
    routes,
    errorChains,
    notFoundChains,
    layoutChains,
    middlewareChains,
    helpFiles,
    globalError: rootFiles['global-error'],
    notFound: rootFiles['not-found'],
    groupNotFounds,
    env: rootFiles.env,
    version: rootFiles.version,
  };

  // 副作用は「そのコマンドが読み込むもの全部」から数える (ADR 32)。
  // ファイルごとの解析は使い回すので、コマンドが増えても歩き直さない
  const cache = new Map();
  const effects = new Map<string, EffectReport>();
  for (const route of routes) {
    effects.set(
      route.name,
      await analyzeEffects(loadedFiles(wiring, route), cache)
    );
  }

  // strict: `none` を名乗れないコマンドを通さない (ADR 34)。何に当たったか
  // と、そこまでの経路を全部まとめて言う (1 件ずつ直して回さないように)
  if (options.strictEffects === true) {
    const refused: string[] = [];
    for (const route of routes) {
      const report = effects.get(route.name);
      if (report === undefined || report.escapes.length === 0) continue;
      if (await acceptsUnknown(route.files.cmd as string)) continue;
      const where = route.files.cmd as string;
      const reasons = report.escapes
        .map(
          (escape) =>
            `    ${escape.via}: ${escape.path.map((f) => relative(process.cwd(), f)).join(' -> ')}`
        )
        .join('\n');
      refused.push(
        `  ${route.name || '(root)'}: analysis gave up, so no effect can be ruled out\n${reasons}\n` +
          `    Fix the code above, or add \`export const unsafeEval = true\` to ${where} to accept unknown`
      );
    }
    if (refused.length > 0) {
      throw new Error(`Effects could not be verified:\n${refused.join('\n')}`);
    }
  }

  await mkdir(workDir, { recursive: true });
  await writeIfChanged(
    files.routes,
    generateRoutes(
      {
        ...wiring,
        effects: new Map(
          [...effects].map(([name, report]) => [name, report.effects])
        ),
      },
      workDir
    )
  );
  await writeIfChanged(files.entry, generateEntry(program, bin));
  const types = generateTypes(evaluated, env.spec, workDir);
  for (const { file, nodes } of types.unsupported) {
    warnings.push(...stdinSchemaWarnings(file, nodes));
  }
  await writeIfChanged(files.types, types.text);

  // 型が揃った後に props の注釈を補う。生成した Routes のキーと同じ名前を書く
  const annotated =
    options.annotate === true
      ? [
          ...(await annotateCommands(routes)),
          ...(await annotateDeclarations(routes, rootFiles)),
        ]
      : [];

  return {
    routes,
    rootFiles,
    inherited,
    evaluated,
    files,
    warnings,
    program,
    bin,
    effects,
    annotated,
  };
}

export async function build(options: BuildOptions = {}): Promise<BuildResult> {
  const generated = await generate(options);
  const outDir = options.outDir ?? 'dist';
  const bundled = await bundle({
    entry: generated.files.entry,
    outDir,
    outFile: options.outFile,
    minify: options.minify,
  });

  // 補完シムは構成に依存しないが、コマンド名は build 時に決まるのでここで書く
  const bin = generated.bin;
  const completionPath = join(outDir, 'completions', completionFileName(bin));
  await mkdir(join(outDir, 'completions'), { recursive: true });
  await writeIfChanged(completionPath, generateZshCompletion(bin));

  return {
    ...generated,
    outPath: bundled.outPath,
    bytes: bundled.bytes,
    completionPath,
  };
}
