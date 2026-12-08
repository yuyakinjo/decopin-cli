/**
 * 規約ファイルが呼ばれる順番の図 (#77) が、今の `run()` の写しであること。
 *
 * 図は scripts/lifecycle.tsx が実際に回して記録したもの。`run.tsx` を直して
 * 順番が変わったのに図が古いままなら、ここで落ちる (ADR 15)
 */
import { describe, expect, test } from 'bun:test';

import {
  BRANCHES,
  DIAGRAM_DOC,
  DIAGRAM_DOC_JA,
  DIAGRAM_END,
  DIAGRAM_START,
  NOTES,
  renderDiagram,
  sharedPrefix,
} from '../../scripts/lifecycle-diagram.ts';
import {
  DOC,
  DOC_JA,
  END,
  renderLifecycle,
  splice,
  START,
  traceDiagram,
  traceLifecycle,
} from '../../scripts/lifecycle.tsx';

const scenarios = await traceLifecycle();
const diagram = await traceDiagram();
const DIAGRAM_MARKERS = [DIAGRAM_START, DIAGRAM_END] as const;

describe('ライフサイクル図', () => {
  test('project-structure.md の図が今の実行順と一致する (古ければ bun run docs:lifecycle)', async () => {
    const document = await Bun.file(DOC).text();
    expect(document).toBe(splice(document, renderLifecycle(scenarios)));
  });

  test('日本語版 (site/i18n/ja) の図も今の実行順と一致する', async () => {
    const document = await Bun.file(DOC_JA).text();
    expect(document).toBe(splice(document, renderLifecycle(scenarios, 'ja')));
  });

  test('目印が無ければ黙って素通りせずに投げる', () => {
    expect(() => splice('no markers', `${START}\n${END}`)).toThrow(START);
  });

  test('背骨 (cli user show alice) の順番は、図を描き直しても変わらない', () => {
    // 図との一致は描き直せば通る。順番そのものを変えるなら、ここも意図して直す
    const files = diagram.main.steps.map(
      (step) =>
        `${step.file}${step.phase === undefined ? '' : ` ${step.phase}`}`
    );
    expect(files).toEqual([
      'user/show/argv.tsx',
      'env.tsx',
      'middleware.tsx before next()',
      'user/middleware.tsx before next()',
      'user/show/stdin.tsx',
      'user/show/data.tsx',
      'user/show/output.tsx',
      'user/show/cmd.tsx',
      'user/middleware.tsx after next()',
      'middleware.tsx after next()',
      'layout.tsx',
      'user/layout.tsx',
      'user/show/shell.tsx',
    ]);
    expect(diagram.main.exitCode).toBe(0);
  });

  test('middleware の内側で cmd.tsx が呼ばれ、layout はその外で包む', () => {
    const files = (scenarios[0]?.steps ?? []).map(
      (step) =>
        `${step.file}${step.phase === undefined ? '' : ` ${step.phase}`}`
    );
    const at = (file: string) => files.indexOf(file);
    expect(at('user/middleware.tsx before next()')).toBeLessThan(
      at('user/show/cmd.tsx')
    );
    expect(at('user/show/cmd.tsx')).toBeLessThan(
      at('user/middleware.tsx after next()')
    );
    expect(at('middleware.tsx after next()')).toBeLessThan(at('layout.tsx'));
  });
});

describe('ライフサイクルのページの図', () => {
  test('lifecycle.md の図が今の実行順と一致する (古ければ bun run docs:lifecycle)', async () => {
    const document = await Bun.file(DIAGRAM_DOC).text();
    expect(document).toBe(
      splice(
        document,
        renderDiagram(diagram.main, diagram.branches, 'en'),
        DIAGRAM_MARKERS
      )
    );
  });

  test('日本語版の図も今の実行順と一致する', async () => {
    const document = await Bun.file(DIAGRAM_DOC_JA).text();
    expect(document).toBe(
      splice(
        document,
        renderDiagram(diagram.main, diagram.branches, 'ja'),
        DIAGRAM_MARKERS
      )
    );
  });

  test('図に載せた打ち方は、どれも背骨からどこかで分かれる', () => {
    for (const branch of diagram.branches) {
      const at = sharedPrefix(diagram.main.steps, branch.steps);
      expect(
        at < diagram.main.steps.length || branch.steps.length > at
      ).toBeTrue();
    }
  });

  test('背骨のファイルに説明が無ければ黙って載せずに投げる', () => {
    const extra = {
      ...diagram.main,
      steps: [...diagram.main.steps, { file: 'user/show/unknown.tsx' }],
    };
    expect(() => renderDiagram(extra, diagram.branches, 'en')).toThrow(
      'user/show/unknown.tsx'
    );
  });

  test('背骨に現れない説明が残っていれば投げる', () => {
    const fewer = { ...diagram.main, steps: diagram.main.steps.slice(1) };
    expect(() => renderDiagram(fewer, diagram.branches, 'en')).toThrow(
      'user/show/argv.tsx'
    );
    expect(Object.keys(NOTES)).toContain('user/show/argv.tsx');
  });

  test('分かれる打ち方の記録が説明と食い違えば投げる', () => {
    expect(() =>
      renderDiagram(diagram.main, diagram.branches.slice(1), 'en')
    ).toThrow(`${BRANCHES.length}`);
    const swapped = [...diagram.branches].reverse();
    expect(() => renderDiagram(diagram.main, swapped, 'en')).toThrow(
      'branch 0'
    );
  });
});
