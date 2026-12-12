/** `decopin docs --format md`。リポジトリに置いて GitHub で読む形 */
import { typeLabel } from '../../../core/types/type-node.ts';
import {
  argUsage,
  optionLabel,
} from '../../../features/conventions/help/runtime.tsx';
import type { CommandDoc, DocsResult } from '../document.ts';
import { anchor, displayName, usageLine, visibleOptions } from './shared.ts';

function table(header: readonly string[], rows: readonly string[][]): string {
  return [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.map(cell).join(' | ')} |`),
    '',
  ].join('\n');
}

/** 表の中で改行やパイプが崩れないようにする。全ての列がここを通る */
function cell(value: string | undefined): string {
  if (value === undefined || value === '') return '';
  return value.replaceAll('|', '\\|').replaceAll('\n', ' ');
}

function fence(body: string): string {
  // 出力に囲み記号が現れても閉じないよう、必要なら囲みを伸ばす。
  // 正規表現を使わないのは、囲み記号そのものを探すため (ADR 14 の検査は
  // 素朴な字句解析で、正規表現リテラルの中の引用符を文字列の開始と読む)
  const TICK = '`';
  let longest = 2;
  let run = 0;
  for (const char of body) {
    if (char === TICK) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }
  const wrap = TICK.repeat(longest + 1);
  return `${wrap}\n${body.endsWith('\n') ? body : `${body}\n`}${wrap}\n`;
}

function renderCommand(program: string, doc: CommandDoc): string {
  const title = displayName(program, doc.name);
  const parts = [`## \`${title}\`\n`];
  if (doc.description !== undefined) parts.push(`${doc.description}\n`);
  parts.push('### Usage\n', fence(usageLine(program, doc.name, doc.spec)));

  if (doc.spec.args.length > 0) {
    parts.push(
      '### Arguments\n',
      table(
        ['Argument', 'Type', 'Required', 'Default', 'Description'],
        doc.spec.args.map((arg) => [
          `\`${argUsage(arg)}\``,
          typeLabel(arg.type),
          arg.required ? 'yes' : 'no',
          arg.defaultValue === undefined
            ? ''
            : `\`${JSON.stringify(arg.defaultValue)}\``,
          arg.description ?? '',
        ])
      )
    );
  }

  const options = visibleOptions(doc.spec);
  if (options.length > 0) {
    parts.push(
      '### Options\n',
      table(
        ['Option', 'Type', 'Required', 'Default', 'Description'],
        options.map((option) => [
          `\`${optionLabel(option).trim()}\``,
          typeLabel(option.type),
          option.required ? 'yes' : 'no',
          option.defaultValue === undefined
            ? ''
            : `\`${JSON.stringify(option.defaultValue)}\``,
          option.description ?? '',
        ])
      )
    );
  }

  if (doc.runs.length > 0) {
    parts.push('### Examples\n');
    for (const run of doc.runs) {
      if (run.description !== undefined) parts.push(`${run.description}\n`);
      parts.push(fence(`$ ${run.command}`));
      if (run.skipped) {
        parts.push('_not run_\n');
        continue;
      }
      // 失敗を成功に見せない。終了コードは 0 でないときだけ出す
      if (run.exitCode !== 0) {
        parts.push(`**failed (exit ${run.exitCode})**\n`);
      }
      if (run.output !== '') parts.push(fence(run.output));
    }
  }
  return parts.join('\n');
}

export function renderMarkdown({ program, commands }: DocsResult): string {
  const list = commands.map((doc) => {
    const title = displayName(program, doc.name);
    const summary =
      doc.description === undefined ? '' : ` — ${cell(doc.description)}`;
    return `- [\`${title}\`](#${anchor(title)})${summary}`;
  });
  return [
    `# ${program}\n`,
    '## Commands\n',
    `${list.join('\n')}\n`,
    ...commands.map((doc) => renderCommand(program, doc)),
  ].join('\n');
}
