/**
 * Lighthouse CI の結果を PR コメントにまとめる処理 (scripts/lighthouse-summary.ts)。
 *
 * manifest.json の代表の実行だけを拾うこと、表の形と色分けを確かめる。
 */
import { describe, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  formatSummary,
  loadResults,
  type PageResult,
} from '../../scripts/lighthouse-summary.ts';

const page: PageResult = {
  path: '/conventions/data/',
  scores: {
    performance: 0.95,
    accessibility: 1,
    'best-practices': 0.4,
    seo: 1,
  },
  metrics: { cls: 0.137, lcp: 1234, tbt: 12.4 },
};

describe('formatSummary', () => {
  test('ページごとに 1 行、スコアと指標を色分けして並べる', () => {
    const text = formatSummary([page]);
    expect(text).toContain(
      '| Page | Perf | A11y | BP | SEO | CLS | LCP | TBT |'
    );
    expect(text).toContain(
      '| `/conventions/data/` | 🟢 95 | 🟢 100 | 🔴 40 | 🟢 100 | 🟠 0.137 | 1.23 s | 12 ms |'
    );
    expect(text).not.toContain('artifact');
  });

  test('レポートの URL があればリンクを付ける', () => {
    expect(formatSummary([page], 'https://example.com/a')).toContain(
      '[artifact](https://example.com/a)'
    );
  });
});

describe('loadResults', () => {
  test('代表の実行だけを、パス順に読む', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'decopin-lighthouse-'));
    try {
      const report = (cls: number) => ({
        audits: {
          'cumulative-layout-shift': { numericValue: cls },
          'largest-contentful-paint': { numericValue: 250 },
          'total-blocking-time': { numericValue: 0 },
        },
      });
      await Bun.write(join(dir, 'b.json'), JSON.stringify(report(0.2)));
      await Bun.write(join(dir, 'b2.json'), JSON.stringify(report(0.9)));
      await Bun.write(join(dir, 'a.json'), JSON.stringify(report(0)));
      const entry = (
        url: string,
        file: string,
        isRepresentativeRun: boolean
      ) => ({
        url,
        isRepresentativeRun,
        jsonPath: join(dir, file),
        summary: { performance: 1 },
      });
      await Bun.write(
        join(dir, 'manifest.json'),
        JSON.stringify([
          entry('http://localhost:1234/b/', 'b.json', true),
          entry('http://localhost:1234/b/', 'b2.json', false),
          entry('http://localhost:1234/', 'a.json', true),
        ])
      );
      const results = await loadResults(dir);
      expect(results.map((r) => [r.path, r.metrics.cls])).toEqual([
        ['/', 0],
        ['/b/', 0.2],
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
