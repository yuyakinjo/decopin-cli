#!/usr/bin/env bun
/**
 * Lighthouse CI の結果を PR コメント用の Markdown にまとめる。
 *
 *   bun scripts/lighthouse-summary.ts [.lighthouseci/reports] [artifact の URL]
 *
 * `lhci upload --target=filesystem` が書く manifest.json から、ページごとに
 * 代表の実行 (中央値) を拾い、4 カテゴリのスコアと CLS / LCP / TBT を表にする。
 * CI 上の数値は環境で揺れるので、PR を落とす条件 (lighthouserc.json の assert) は
 * CLS と Accessibility だけ。ここでの表示は参考値。
 */
import { join } from 'node:path';

export interface ManifestEntry {
  url: string;
  isRepresentativeRun: boolean;
  jsonPath: string;
  summary: Record<string, number>;
}

export interface PageResult {
  path: string;
  scores: Record<string, number>;
  /** 単位は CLS がそのまま、LCP / TBT がミリ秒 */
  metrics: { cls: number; lcp: number; tbt: number };
}

const CATEGORIES = [
  ['performance', 'Perf'],
  ['accessibility', 'A11y'],
  ['best-practices', 'BP'],
  ['seo', 'SEO'],
] as const;

/** 0〜1 のスコアを 0〜100 に (しきい値の色は Lighthouse と同じ 90 / 50) */
function score(value: number | undefined): string {
  if (value === undefined) return '-';
  const n = Math.round(value * 100);
  const mark = n >= 90 ? '🟢' : n >= 50 ? '🟠' : '🔴';
  return `${mark} ${n}`;
}

function cls(value: number): string {
  const mark = value <= 0.1 ? '🟢' : value <= 0.25 ? '🟠' : '🔴';
  return `${mark} ${value.toFixed(3)}`;
}

function ms(value: number): string {
  return value >= 1000
    ? `${(value / 1000).toFixed(2)} s`
    : `${Math.round(value)} ms`;
}

/** manifest.json と各レポートの JSON から、ページごとの代表値を取り出す */
export async function loadResults(dir: string): Promise<PageResult[]> {
  const manifest = (await Bun.file(
    join(dir, 'manifest.json')
  ).json()) as ManifestEntry[];
  const results: PageResult[] = [];
  for (const entry of manifest.filter((e) => e.isRepresentativeRun)) {
    const report = (await Bun.file(entry.jsonPath).json()) as {
      audits: Record<string, { numericValue?: number }>;
    };
    const metric = (id: string): number => report.audits[id]?.numericValue ?? 0;
    results.push({
      path: new URL(entry.url).pathname,
      scores: entry.summary,
      metrics: {
        cls: metric('cumulative-layout-shift'),
        lcp: metric('largest-contentful-paint'),
        tbt: metric('total-blocking-time'),
      },
    });
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

/** PR コメントの本文 */
export function formatSummary(
  results: PageResult[],
  reportUrl?: string
): string {
  const header = [
    'Page',
    ...CATEGORIES.map(([, label]) => label),
    'CLS',
    'LCP',
    'TBT',
  ];
  const rows = results.map((r) => [
    `\`${r.path}\``,
    ...CATEGORIES.map(([key]) => score(r.scores[key])),
    cls(r.metrics.cls),
    ms(r.metrics.lcp),
    ms(r.metrics.tbt),
  ]);
  const table = [header, header.map(() => '---'), ...rows]
    .map((cells) => `| ${cells.join(' | ')} |`)
    .join('\n');
  return [
    '## Lighthouse',
    '',
    table,
    '',
    'Desktop preset, median of 3 runs on the CI runner. Only CLS (≤ 0.1) and Accessibility (≥ 90) fail the check; the other numbers vary between runs and are for reference.',
    ...(reportUrl ? ['', `Full HTML reports: [artifact](${reportUrl})`] : []),
    '',
  ].join('\n');
}

if (import.meta.main) {
  const [dir = '.lighthouseci/reports', reportUrl] = process.argv.slice(2);
  process.stdout.write(
    formatSummary(await loadResults(dir), reportUrl || undefined)
  );
}
