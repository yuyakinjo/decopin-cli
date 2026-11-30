/**
 * LLM に渡すテキスト版のドキュメントを組み立てる (ADR 56)。
 *
 * llms.txt の慣習 (https://llmstxt.org/) に沿い、site/nav.json と各ページの
 * frontmatter (title / description) から機械的に作る。手で書く部分は無いので、
 * ページを足せば索引にも全文にも載る。
 *
 *   llms.txt       節ごとに `- [title](<url>.md): description` を並べた索引
 *   llms-full.txt  全ページを nav.json の順につないだもの (URL を 1 本渡す用)
 *   <slug>.md      各ページの Markdown
 *
 * リンクは HTML のページではなく各ページの .md を指す絶対 URL に書き換える。
 * 取ってきた LLM が、ナビなどの混ざらない素の Markdown をそのまま読めるように。
 * 英語版だけを出す (LLM は英語の文書を読んで日本語で答えられる)。
 */

export interface LlmsSite {
  title: string;
  tagline: string;
  /** サイトの絶対 URL (`https://example.com/base`)。末尾の `/` は無し */
  url: string;
  sections: { title: string; pages: string[] }[];
}

export interface LlmsPage {
  slug: string;
  title: string;
  description: string;
  /** frontmatter を除いた英語の Markdown */
  body: string;
}

const FENCE = '```';
/** 生成領域の目印 (scripts/site-translate.ts)。LLM には要らない */
const REGION_MARK = /^<!-- [\w-]+:(start|end) -->$/;
/** サイト内リンク `](/guides/mcp/#anchor)`。`//` で始まるものは外部 */
const SITE_LINK = /\]\(\/(?!\/)([^)\s]*)\)/g;

export function markdownUrl(site: Pick<LlmsSite, 'url'>, slug: string): string {
  return `${site.url}/${slug}.md`;
}

/**
 * 本文のサイト内リンクを絶対 URL にし、生成領域の目印を消す。
 * ページへのリンクは .md を指す。nav.json に無いページへのリンクは落とす
 */
export function toLlmsMarkdown(
  body: string,
  site: Pick<LlmsSite, 'url'>,
  slugs: ReadonlySet<string>
): string {
  const lines: string[] = [];
  let inCode = false;
  for (const line of body.split('\n')) {
    if (line.startsWith(FENCE)) {
      inCode = !inCode;
      lines.push(line);
      continue;
    }
    if (inCode) {
      lines.push(line);
      continue;
    }
    if (REGION_MARK.test(line.trim())) continue;
    lines.push(
      line.replace(SITE_LINK, (_, target: string) => {
        const hash = target.indexOf('#');
        const path = hash === -1 ? target : target.slice(0, hash);
        const fragment = hash === -1 ? '' : target.slice(hash);
        if (path.startsWith('assets/'))
          return `](${site.url}/${path}${fragment})`;
        const slug = path.replace(/\/$/, '');
        if (slug === '') return `](${site.url}/${fragment})`;
        if (!slugs.has(slug)) {
          throw new Error(
            `link to /${target} does not match any page in nav.json`
          );
        }
        return `](${markdownUrl(site, slug)}${fragment})`;
      })
    );
  }
  return lines.join('\n').trim();
}

/** `<slug>.md` の中身。先頭にタイトルと説明を置く */
export function pageMarkdown(
  page: LlmsPage,
  site: Pick<LlmsSite, 'url'>,
  slugs: ReadonlySet<string>
): string {
  return `# ${page.title}\n\n> ${page.description}\n\n${toLlmsMarkdown(page.body, site, slugs)}\n`;
}

/** 説明 (frontmatter の description) が無いページ。索引の行が作れない */
export function missingDescriptions(pages: readonly LlmsPage[]): string[] {
  return pages
    .filter((page) => page.description.trim() === '')
    .map((page) => page.slug);
}

function header(site: LlmsSite): string {
  return `# ${site.title}\n\n> ${site.tagline}`;
}

export function llmsTxt(site: LlmsSite, pages: readonly LlmsPage[]): string {
  const bySlug = new Map(pages.map((page) => [page.slug, page]));
  const sections = site.sections.map((section) => {
    const items = section.pages.flatMap((slug) => {
      const page = bySlug.get(slug);
      return page === undefined
        ? []
        : [
            `- [${page.title}](${markdownUrl(site, slug)}): ${page.description}`,
          ];
    });
    return `## ${section.title}\n\n${items.join('\n')}`;
  });
  return [
    header(site),
    `Every link below points to the Markdown source of a documentation page. All pages in one file: ${site.url}/llms-full.txt`,
    ...sections,
  ]
    .join('\n\n')
    .concat('\n');
}

export function llmsFullTxt(
  site: LlmsSite,
  pages: readonly LlmsPage[],
  slugs: ReadonlySet<string>
): string {
  const ordered = site.sections.flatMap((section) =>
    section.pages.flatMap((slug) => pages.filter((page) => page.slug === slug))
  );
  const bodies = ordered.map(
    (page) =>
      `# ${page.title}\n\nSource: ${markdownUrl(site, page.slug)}\n\n> ${page.description}\n\n${toLlmsMarkdown(page.body, site, slugs)}`
  );
  return [header(site), ...bodies].join('\n\n').concat('\n');
}
