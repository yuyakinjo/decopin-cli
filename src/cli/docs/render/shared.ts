/**
 * どの形式でも同じになるべき部分。打つ形・見出し・リンク先は形式ごとに
 * 作り直すと、同じ文書の Markdown 版と HTML 版で呼び方が食い違う
 */
import type {
  ArgvSpec,
  OptionSpec,
} from '../../../features/conventions/argv/spec.ts';
import {
  argUsage,
  optionLabel,
} from '../../../features/conventions/help/runtime.tsx';

/** help に出すオプションだけ。hidden はどの形式でも載せない */
export function visibleOptions(spec: ArgvSpec): OptionSpec[] {
  return spec.options.filter((option) => !option.hidden);
}

/** そのコマンドを打つときの 1 行 */
export function usageLine(
  program: string,
  name: string,
  spec: ArgvSpec
): string {
  return [
    program,
    ...(name === '' ? [] : name.split('/')),
    ...spec.args.map(argUsage),
    ...visibleOptions(spec).map((option) =>
      option.required
        ? optionLabel(option).trim()
        : `[${optionLabel(option).trim()}]`
    ),
  ].join(' ');
}

/** 見出しへのリンク先 (GitHub の付け方に合わせる。HTML の id も同じにする) */
export function anchor(title: string): string {
  return title
    .toLowerCase()
    .replaceAll(/[^\w\- ]/g, '')
    .replaceAll(' ', '-');
}

/** 打つときの名前 (`user/list` ではなく `cli user list`) */
export function displayName(program: string, name: string): string {
  return name === '' ? program : `${program} ${name.replaceAll('/', ' ')}`;
}
