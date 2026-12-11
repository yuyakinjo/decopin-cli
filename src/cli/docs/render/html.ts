/**
 * `decopin docs --format html`。1 ファイルで完結するページ。
 *
 * スクリプトも外部の CSS・フォントも読まない。どこに置いても (file:// でも、
 * 社内の静的ホスティングでも) 同じに見え、開くだけで外へ通信しない。
 * ADR 45 のとおり押して実行する仕掛けは持たない — 結果はもう貼ってある。
 *
 * 文書に入る文字列は全て `escape` を通す。説明も例の出力も利用者の
 * 書いたもの・コマンドが出したもので、そのまま埋めるとページを書き換えられる
 */
import { visibleControls } from '../../../core/text.ts';
import { typeLabel } from '../../../core/types/type-node.ts';
import {
  argUsage,
  optionLabel,
} from '../../../features/conventions/help/runtime.tsx';
import type { CommandDoc, DocsResult } from '../document.ts';
import { anchor, displayName, usageLine, visibleOptions } from './shared.ts';

function escape(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** 例の出力。制御文字は HTML に入れられないので見える表記にする (ADR 51) */
function output(value: string): string {
  return escape(visibleControls(value));
}

function code(value: string): string {
  return `<code>${escape(value)}</code>`;
}

function defaultCell(value: unknown): string {
  return value === undefined ? '' : code(JSON.stringify(value));
}

function table(header: readonly string[], rows: readonly string[][]): string {
  const head = header.map((label) => `<th>${escape(label)}</th>`).join('');
  const body = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`)
    .join('\n');
  return `<table>\n<thead><tr>${head}</tr></thead>\n<tbody>\n${body}\n</tbody>\n</table>`;
}

function renderCommand(program: string, doc: CommandDoc): string {
  const title = displayName(program, doc.name);
  const parts = [
    `<section id="${escape(anchor(title))}">`,
    `<h2>${code(title)}</h2>`,
  ];
  if (doc.description !== undefined) {
    parts.push(`<p>${escape(doc.description)}</p>`);
  }
  parts.push(
    '<h3>Usage</h3>',
    `<pre class="usage">${escape(usageLine(program, doc.name, doc.spec))}</pre>`
  );

  if (doc.spec.args.length > 0) {
    parts.push(
      '<h3>Arguments</h3>',
      table(
        ['Argument', 'Type', 'Required', 'Default', 'Description'],
        doc.spec.args.map((arg) => [
          code(argUsage(arg)),
          escape(typeLabel(arg.type)),
          arg.required ? 'yes' : 'no',
          defaultCell(arg.defaultValue),
          escape(arg.description ?? ''),
        ])
      )
    );
  }

  const options = visibleOptions(doc.spec);
  if (options.length > 0) {
    parts.push(
      '<h3>Options</h3>',
      table(
        ['Option', 'Type', 'Required', 'Default', 'Description'],
        options.map((option) => [
          code(optionLabel(option).trim()),
          escape(typeLabel(option.type)),
          option.required ? 'yes' : 'no',
          defaultCell(option.defaultValue),
          escape(option.description ?? ''),
        ])
      )
    );
  }

  if (doc.runs.length > 0) {
    parts.push('<h3>Examples</h3>');
    for (const run of doc.runs) {
      // 失敗を成功に見せない。見た目も分ける
      const failed = !run.skipped && run.exitCode !== 0;
      parts.push(`<div class="example${failed ? ' failed' : ''}">`);
      if (run.description !== undefined) {
        parts.push(`<p>${escape(run.description)}</p>`);
      }
      // 状態は打った行より前に置く。打った行と出力は 1 つの枠に見せたい
      if (failed) {
        parts.push(`<p class="status">failed (exit ${run.exitCode})</p>`);
      }
      parts.push(`<pre class="command">$ ${escape(run.command)}</pre>`);
      if (run.skipped) {
        parts.push('<p class="note">not run</p>');
      } else if (run.output !== '') {
        parts.push(`<pre class="output">${output(run.output)}</pre>`);
      }
      parts.push('</div>');
    }
  }
  parts.push('</section>');
  return parts.join('\n');
}

const STYLE = `
:root { color-scheme: light dark; --fg: #1f2328; --muted: #59636e; --bg: #fff;
  --panel: #f6f8fa; --line: #d1d9e0; --accent: #0969da; --danger: #cf222e; }
@media (prefers-color-scheme: dark) { :root { --fg: #f0f6fc; --muted: #9198a1;
  --bg: #0d1117; --panel: #151b23; --line: #3d444d; --accent: #4493f8; --danger: #f85149; } }
* { box-sizing: border-box; }
body { margin: 0 auto; max-width: 960px; padding: 2rem 1.5rem 4rem; color: var(--fg);
  background: var(--bg); font: 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; }
h1 { font-size: 2rem; margin: 0 0 1.5rem; }
h2 { font-size: 1.4rem; margin: 3rem 0 .5rem; padding-bottom: .3rem; border-bottom: 1px solid var(--line); }
h3 { font-size: 1rem; margin: 1.5rem 0 .5rem; color: var(--muted); }
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
code, pre { font: 14px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
pre { margin: .5rem 0; padding: .75rem 1rem; overflow-x: auto; background: var(--panel);
  border: 1px solid var(--line); border-radius: 6px; white-space: pre; }
pre.output { margin-top: -.5rem; border-top: none; border-radius: 0 0 6px 6px; }
pre.command:has(+ pre.output) { border-radius: 6px 6px 0 0; }
table { width: 100%; border-collapse: collapse; margin: .5rem 0; font-size: 14px; }
th, td { text-align: left; vertical-align: top; padding: .4rem .6rem; border: 1px solid var(--line); }
th { background: var(--panel); }
nav ul { padding-left: 1.2rem; }
nav li { margin: .2rem 0; }
.summary { color: var(--muted); }
.example { margin: 1rem 0; }
.example > p { margin: 0 0 .25rem; }
.note { color: var(--muted); font-style: italic; }
.failed .status { color: var(--danger); font-weight: 600; margin: 0 0 .25rem; }
.failed pre { border-color: var(--danger); }
`;

export function renderHtml({ program, commands }: DocsResult): string {
  const list = commands.map((doc) => {
    const title = displayName(program, doc.name);
    const summary =
      doc.description === undefined
        ? ''
        : ` <span class="summary">— ${escape(doc.description)}</span>`;
    return `<li><a href="#${escape(anchor(title))}">${code(title)}</a>${summary}</li>`;
  });
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="decopin docs">
<title>${escape(program)} — command reference</title>
<style>${STYLE}</style>
</head>
<body>
<h1>${escape(program)}</h1>
<nav>
<h2>Commands</h2>
<ul>
${list.join('\n')}
</ul>
</nav>
${commands.map((doc) => renderCommand(program, doc)).join('\n')}
</body>
</html>
`;
}
