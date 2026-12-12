/**
 * `decopin docs --format` の振り分け。
 *
 * どの形式も `documentApp` が集めた同じ中身から書く。例を走らせるのは
 * 1 度だけで、形式を変えても載る出力は変わらない。
 *
 * 全部ビルドする側 (`decopin docs`) の道具で、出来上がった CLI のバンドル
 * には入らない。生成される entry.ts はここを import しない
 */
import type { RenderOptions } from '../../../core/renderer/render.ts';
import type { DocsResult } from '../document.ts';
import { renderHtml } from './html.ts';
import { renderJson } from './json.ts';
import { renderMarkdown } from './markdown.ts';
import { renderText } from './text.tsx';

/** 並び順が help に出る順。先頭が既定 */
export const DOCS_FORMATS = ['md', 'text', 'html', 'json'] as const;

export type DocsFormat = (typeof DOCS_FORMATS)[number];

export function isDocsFormat(value: string): value is DocsFormat {
  return (DOCS_FORMATS as readonly string[]).includes(value);
}

export interface RenderDocsOptions {
  /** `text` の色の判定に使う。他の形式は色を持たない */
  text?: RenderOptions;
}

export async function renderDocs(
  result: DocsResult,
  format: DocsFormat,
  options: RenderDocsOptions = {}
): Promise<string> {
  switch (format) {
    case 'md':
      return renderMarkdown(result);
    case 'text':
      return renderText(result, options.text);
    case 'html':
      return renderHtml(result);
    case 'json':
      return renderJson(result);
  }
}
