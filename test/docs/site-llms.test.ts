/**
 * LLM に渡すテキスト版 (llms.txt / llms-full.txt / <slug>.md) の組み立て (ADR 56)。
 *
 * 索引の行は nav.json と frontmatter から機械的に作るので、ここでは
 * 「全ページに説明がある」「サイト内リンクがすべて .md の絶対 URL になる」
 * ことを実際の site/content で確かめる。
 */
import { describe, expect, test } from 'bun:test';

import {
  llmsFullTxt,
  type LlmsPage,
  type LlmsSite,
  llmsTxt,
  missingDescriptions,
  pageMarkdown,
  toLlmsMarkdown,
} from '../../scripts/site-llms.ts';

const nav = (await Bun.file('site/nav.json').json()) as {
  title: string;
  tagline: string;
  origin: string;
  sections: { title: string; pages: string[] }[];
};
const site: LlmsSite = {
  title: nav.title,
  tagline: nav.tagline,
  url: `${nav.origin}/decopin-cli`,
  sections: nav.sections,
};
const slugs = new Set(nav.sections.flatMap((section) => section.pages));

function parse(slug: string, source: string): LlmsPage {
  const front = /^---\n([\s\S]*?)\n---\n/.exec(source);
  const field = (name: string) =>
    new RegExp(`^${name}:(.*)$`, 'm').exec(front?.[1] ?? '')?.[1]?.trim() ?? '';
  return {
    slug,
    title: field('title'),
    description: field('description'),
    body: source.slice(front?.[0].length ?? 0),
  };
}

const pages = await Promise.all(
  [...slugs].map(async (slug) =>
    parse(slug, await Bun.file(`site/content/${slug}.md`).text())
  )
);

describe('toLlmsMarkdown', () => {
  const url = 'https://example.com/base';
  const known = new Set(['guides/mcp', 'conventions/data']);

  test('ページへのリンクは .md の絶対 URL にし、#fragment を残す', () => {
    expect(
      toLlmsMarkdown(
        'See [MCP](/guides/mcp/) and [json](/conventions/data/#failures-under---json).',
        { url },
        known
      )
    ).toBe(
      'See [MCP](https://example.com/base/guides/mcp.md) and [json](https://example.com/base/conventions/data.md#failures-under---json).'
    );
  });

  test('画像は .md にせず絶対 URL にする', () => {
    expect(
      toLlmsMarkdown('![demo](/assets/ppr/deploy.gif)', { url }, known)
    ).toBe('![demo](https://example.com/base/assets/ppr/deploy.gif)');
  });

  test('外部リンクとコードブロックの中は変えない', () => {
    const body = [
      '[x](https://example.org/) [y](//cdn.example.org/a.js)',
      '```md',
      '[z](/guides/mcp/)',
      '```',
    ].join('\n');
    expect(toLlmsMarkdown(body, { url }, known)).toBe(body);
  });

  test('生成領域の目印は消す', () => {
    expect(
      toLlmsMarkdown(
        'a\n<!-- lifecycle:start -->\nb\n<!-- lifecycle:end -->',
        { url },
        known
      )
    ).toBe('a\nb');
  });

  test('nav.json に無いページへのリンクは落とす', () => {
    expect(() => toLlmsMarkdown('[x](/nope/)', { url }, known)).toThrow(
      'link to /nope/ does not match any page in nav.json'
    );
  });
});

describe('site/content から作るテキスト版', () => {
  test('nav.json のページにはすべて description がある', () => {
    expect(missingDescriptions(pages)).toEqual([]);
  });

  test('llms.txt は nav.json の全ページを節ごとに 1 行ずつ載せる', () => {
    const text = llmsTxt(site, pages);
    expect(text.startsWith(`# ${nav.title}\n\n> ${nav.tagline}\n`)).toBe(true);
    for (const section of nav.sections) {
      expect(text).toContain(`\n## ${section.title}\n`);
    }
    const items = text.split('\n').filter((line) => line.startsWith('- ['));
    expect(items).toHaveLength(slugs.size);
    for (const item of items) {
      expect(item).toMatch(
        /^- \[[^\]]+\]\(https:\/\/yuyakinjo\.github\.io\/decopin-cli\/[\w/-]+\.md\): \S/
      );
    }
  });

  test('全文と各ページにサイト内リンク (/…) が残らない', () => {
    const outside = (markdown: string) =>
      markdown
        .split(/^```.*$/m)
        .filter((_, index) => index % 2 === 0)
        .join('');
    const full = llmsFullTxt(site, pages, slugs);
    expect(outside(full)).not.toMatch(/\]\(\/(?!\/)/);
    for (const page of pages) {
      expect(outside(pageMarkdown(page, site, slugs))).not.toMatch(
        /\]\(\/(?!\/)/
      );
    }
  });

  test('llms-full.txt は nav.json の順にページを並べる', () => {
    const full = llmsFullTxt(site, pages, slugs);
    const order = [
      ...full.matchAll(/^Source: \S+\/decopin-cli\/(.+)\.md$/gm),
    ].map((match) => match[1]);
    expect(order).toEqual([...slugs]);
  });
});
