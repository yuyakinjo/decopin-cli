/**
 * ライフサイクルの図 (site/content/getting-started/lifecycle.md) を、
 * 実際に `run()` を回した記録から組み立てる。
 *
 * 図の順番と分かれ道は記録 (scripts/lifecycle.tsx の `trace()`) から出す。
 * 手で書くのは、ファイルと打ち方に添える説明文だけ。説明が無い記録や、
 * 記録に現れない説明があれば投げる。だから `run.tsx` の順番が変われば図も
 * 変わり、test/docs/lifecycle.test.ts が古い図を落とす (ADR 15)。
 */
import { INHERITED_FILES } from '../src/features/inherited/index.ts';
import { ROOT_ONLY_FILES } from '../src/features/root-only/index.ts';
import type { Scenario, Step } from './lifecycle.tsx';

export const DIAGRAM_START = '<!-- lifecycle-diagram:start -->';
export const DIAGRAM_END = '<!-- lifecycle-diagram:end -->';

export const DIAGRAM_DOC = new URL(
  '../site/content/getting-started/lifecycle.md',
  import.meta.url
).pathname;

/** 日本語版の生成領域 (scripts/site-translate.ts が丸ごと差し替える) */
export const DIAGRAM_DOC_JA = new URL(
  '../site/i18n/ja/getting-started/lifecycle.lifecycle-diagram.md',
  import.meta.url
).pathname;

type Lang = 'en' | 'ja';
type Text = Record<Lang, string>;

/** 図の背骨になる打ち方。すべてのファイルを通る */
export const MAIN_RUN = ['user', 'show', 'alice'] as const;

/**
 * 背骨から分かれる打ち方と、その説明。どこで分かれるかは記録が決める
 * (背骨と同じ順に呼ばれた最後のファイルの直後)。並びは図の上からの順
 */
export const BRANCHES: readonly { argv: readonly string[]; why: Text }[] = [
  {
    argv: ['--version'],
    why: {
      en: 'Answered before any command is resolved.',
      ja: 'コマンドを解決する前に答える。',
    },
  },
  {
    argv: ['nope'],
    why: {
      en: 'An unknown command that matches no group goes to the root `not-found.tsx`.',
      ja: 'どのグループにも当たらない未知のコマンドは、ルートの `not-found.tsx` へ。',
    },
  },
  {
    argv: ['user', 'shwo'],
    why: {
      en: 'An unknown command inside `user/` goes to the nearest group’s `not-found.tsx`.',
      ja: '`user/` の中の未知のコマンドは、いちばん近いグループの `not-found.tsx` へ。',
    },
  },
  {
    argv: ['user'],
    why: {
      en: 'A group, not a command: its `help.tsx` lists what is inside.',
      ja: 'コマンドではなくグループ。その `help.tsx` が中身を並べる。',
    },
  },
  {
    argv: ['user', 'show', 'alice', '--help'],
    why: {
      en: '`help.tsx` replaces the usage. A replaced help is wrapped by `layout.tsx`.',
      ja: '`help.tsx` が使い方を差し替える。差し替えた help は `layout.tsx` に包まれる。',
    },
  },
  {
    argv: ['__complete', '--', 'user', 'show', ''],
    why: {
      en: 'Tab completion asks `complete.tsx` for candidates.',
      ja: 'Tab 補完は `complete.tsx` に候補を聞く。',
    },
  },
  {
    argv: ['user', 'show', 'alice', '--halt'],
    why: {
      en: '`user/middleware.tsx` returns without calling `next()`. Nothing inside runs, and stdin is left unread.',
      ja: '`user/middleware.tsx` が `next()` を呼ばずに返す。内側は何も動かず、標準入力も読まれない。',
    },
  },
  {
    argv: ['user', 'show', 'alice', '--fail'],
    why: {
      en: '`data.tsx` throws. Only the closest `error.tsx` is called.',
      ja: '`data.tsx` が投げる。呼ばれるのはいちばん近い `error.tsx` だけ。',
    },
  },
  {
    argv: ['user', 'show', 'alice', '--unhandled'],
    why: {
      en: 'Each `error.tsx` throws as well, so the next one out is called, and finally `global-error.tsx`.',
      ja: '`error.tsx` 自身も投げると外側のものへ、最後は `global-error.tsx` へ。',
    },
  },
  {
    argv: ['user', 'show', 'alice', '--missing'],
    why: {
      en: '`notFound()` is shown by the closest `not-found.tsx` alone.',
      ja: '`notFound()` は、いちばん近い `not-found.tsx` 1 つだけが表示する。',
    },
  },
  {
    argv: ['user', 'show', 'alice', '--ask'],
    why: {
      en: '`help()` prints the usage to stderr, as `--help` would.',
      ja: '`help()` は `--help` と同じ使い方を stderr に出す。',
    },
  },
  {
    argv: ['user', 'show', 'alice', '--json', '--fail'],
    why: {
      en: 'With `--json`, a failure skips `error.tsx` and goes to stderr as JSON.',
      ja: '`--json` のときの失敗は `error.tsx` を通らず、JSON で stderr へ。',
    },
  },
  {
    argv: ['user', 'show', 'alice', '--json'],
    why: {
      en: 'With `--json`, the data is printed as is: `cmd.tsx` and `layout.tsx` are skipped.',
      ja: '`--json` のときはデータをそのまま出す。`cmd.tsx` と `layout.tsx` は飛ばす。',
    },
  },
];

/**
 * 背骨の各ファイルに添える説明。キーは `entryKey()` の形。
 * 背骨に無いキーや、説明の無いファイルがあれば投げる
 */
export const NOTES: Readonly<Record<string, Text>> = {
  'user/show/argv.tsx': {
    en: 'Read first. Help, completion and validation all use this declaration.',
    ja: '最初に読む。help・補完・検証のどれもがこの宣言を使う。',
  },
  'env.tsx': {
    en: 'Environment variables are validated, then the arguments.',
    ja: '環境変数を検証し、続けて引数を検証する。',
  },
  'middleware.tsx before next()': {
    en: 'The outermost directory goes first.',
    ja: 'いちばん外側のディレクトリから入る。',
  },
  'user/middleware.tsx before next()': {
    en: 'Then the next one in. Nothing below runs until `next()` is called.',
    ja: '次に内側へ。`next()` を呼ぶまで、ここから下は動かない。',
  },
  'user/show/stdin.tsx': {
    en: 'stdin is read inside the middleware.',
    ja: '標準入力は middleware の内側で読む。',
  },
  'user/show/data.tsx': {
    en: 'The data is computed before anything is shown.',
    ja: '表示より先にデータを確定する。',
  },
  'user/show/output.tsx': {
    en: 'The data is checked against its declared shape.',
    ja: 'データが宣言した形どおりかを検査する。',
  },
  'user/show/cmd.tsx': {
    en: 'The view renders, with the data as a prop.',
    ja: 'データを props に受け取ってビューを描く。',
  },
  'user/middleware.tsx after next()': {
    en: '`next()` returns, innermost first.',
    ja: '`next()` が内側から順に戻る。',
  },
  'middleware.tsx after next()': {
    en: 'The outermost middleware returns last.',
    ja: 'いちばん外側の middleware が最後に戻る。',
  },
  'layout.tsx': {
    en: 'The output is wrapped, outermost first.',
    ja: '出力を外側から包む。',
  },
  'user/layout.tsx': {
    en: 'The inner layout sits inside the outer one.',
    ja: '内側の layout は外側の layout の中に収まる。',
  },
  'user/show/shell.tsx': {
    en: 'Runs only after a successful exit, then changes the parent shell.',
    ja: '成功したときだけ動き、親シェルを変える。',
  },
};

const UI = {
  en: {
    legend: [
      ['conventions', 'Conventions', 'this command only'],
      ['inherited', 'Inherited', 'from parent directories'],
      ['root-only', 'Root-only', '`app/` only'],
    ],
    fork: 'Leaves the run here',
    none: 'no file is called',
    phase: { 'before next()': 'before next()', 'after next()': 'after next()' },
    end: 'Done',
  },
  ja: {
    legend: [
      ['conventions', 'Conventions', 'そのコマンドだけ'],
      ['inherited', 'Inherited', '親ディレクトリから継承'],
      ['root-only', 'Root-only', '`app/` 直下だけ'],
    ],
    fork: 'ここで分かれる',
    none: 'ファイルは呼ばれない',
    phase: { 'before next()': 'next() の前', 'after next()': 'next() の後' },
    end: '終了',
  },
} as const;

export function entryKey(step: Step): string {
  return step.phase === undefined ? step.file : `${step.file} ${step.phase}`;
}

/** 打ち方を、記録 (`Scenario.command`) と同じ見え方にする */
export function commandOf(argv: readonly string[]): string {
  const shown =
    argv[0] === '__complete'
      ? `${argv.slice(2, -1).join(' ')} <Tab>`
      : argv.join(' ');
  return `cli ${shown}`;
}

type Kind = 'conventions' | 'inherited' | 'root-only';

function baseName(file: string): string {
  return (file.split('/').at(-1) ?? file).replace(/\.tsx$/, '');
}

function kindOf(file: string): Kind {
  const name = baseName(file);
  if ((INHERITED_FILES as readonly string[]).includes(name)) return 'inherited';
  if ((ROOT_ONLY_FILES as readonly string[]).includes(name)) return 'root-only';
  return 'conventions';
}

/** そのファイルの説明ページ。output.tsx は data.tsx のページで扱う */
function pageOf(file: string): string {
  const name = baseName(file);
  return `/${kindOf(file)}/${name === 'output' ? 'data' : name}/`;
}

function escape(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** 説明文の `code` だけを HTML にする (HTML ブロックの中は Markdown にならない) */
function inline(text: string): string {
  return text
    .split('`')
    .map((part, index) =>
      index % 2 === 1 ? `<code>${escape(part)}</code>` : escape(part)
    )
    .join('');
}

function chip(step: Step, lang: Lang): string {
  const kind = kindOf(step.file);
  const phase =
    step.phase === undefined
      ? ''
      : ` <span class="lc-phase">${escape(UI[lang].phase[step.phase])}</span>`;
  return `<a class="lc-file lc-${kind}" href="${pageOf(step.file)}">${escape(step.file)}</a>${phase}`;
}

/** 背骨と同じ順に呼ばれたファイルの数。分かれ道の位置になる */
export function sharedPrefix(main: readonly Step[], other: readonly Step[]) {
  let length = 0;
  while (
    length < main.length &&
    length < other.length &&
    entryKey(main[length]!) === entryKey(other[length]!)
  ) {
    length += 1;
  }
  return length;
}

function exitTag(code: number): string {
  return `<span class="lc-exit">exit ${code}</span>`;
}

/**
 * 目印の間に入れる HTML。空行を入れない (Markdown の HTML ブロックが切れる)
 *
 * @param branches `BRANCHES` と同じ順の記録
 */
export function renderDiagram(
  main: Scenario,
  branches: readonly Scenario[],
  lang: Lang
): string {
  const ui = UI[lang];
  if (branches.length !== BRANCHES.length) {
    throw new Error(
      `expected ${BRANCHES.length} branch runs, got ${branches.length}`
    );
  }

  const keys = main.steps.map(entryKey);
  const unexplained = keys.filter((key) => NOTES[key] === undefined);
  const unused = Object.keys(NOTES).filter((key) => !keys.includes(key));
  if (unexplained.length > 0 || unused.length > 0) {
    throw new Error(
      [
        unexplained.length > 0
          ? `NOTES has no entry for: ${unexplained.join(', ')}`
          : '',
        unused.length > 0
          ? `NOTES entries never called by ${main.command}: ${unused.join(', ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
    );
  }

  // 分かれる位置ごとにまとめる。0 は最初のファイルより前
  const forks = new Map<number, string[]>();
  branches.forEach((branch, index) => {
    const expected = commandOf(BRANCHES[index]!.argv);
    if (branch.command !== expected) {
      throw new Error(`branch ${index} is ${branch.command}, not ${expected}`);
    }
    const at = sharedPrefix(main.steps, branch.steps);
    if (at === main.steps.length && branch.steps.length === at) {
      throw new Error(`${branch.command} never leaves ${main.command}`);
    }
    const rest = branch.steps.slice(at);
    const path =
      rest.length === 0
        ? `<span class="lc-none">${escape(ui.none)}</span>`
        : rest
            .map((step) => chip(step, lang))
            .join('<span class="lc-arrow">→</span>');
    const item = [
      '<li class="lc-run">',
      `<span class="lc-head"><code class="lc-cmd">${escape(branch.command)}</code>${exitTag(branch.exitCode)}</span>`,
      `<span class="lc-why">${inline(BRANCHES[index]!.why[lang])}</span>`,
      `<span class="lc-path">${path}</span>`,
      '</li>',
    ].join('\n');
    forks.set(at, [...(forks.get(at) ?? []), item]);
  });

  const fork = (at: number): string[] => {
    const items = forks.get(at);
    if (items === undefined) return [];
    return [
      '<li class="lc-fork">',
      `<span class="lc-fork-title">${escape(ui.fork)}</span>`,
      '<ul>',
      ...items,
      '</ul>',
      '</li>',
    ];
  };

  const lines: string[] = [
    '<div class="lc">',
    `<p class="lc-legend">${ui.legend
      .map(
        ([kind, name, scope]) =>
          `<span><span class="lc-key lc-${kind}"></span>${escape(name)} <small>${inline(scope)}</small></span>`
      )
      .join('')}</p>`,
    `<p class="lc-start"><code class="lc-cmd">${escape(main.command)}</code></p>`,
    '<ol class="lc-flow">',
  ];
  let depth = 0;
  main.steps.forEach((step, index) => {
    lines.push(...fork(index));
    if (step.phase === 'after next()') depth -= 1;
    lines.push(
      `<li class="lc-step lc-${kindOf(step.file)}" style="--lc-depth: ${depth}">`,
      chip(step, lang),
      `<span class="lc-note">${inline(NOTES[entryKey(step)]![lang])}</span>`,
      '</li>'
    );
    if (step.phase === 'before next()') depth += 1;
  });
  lines.push(...fork(main.steps.length));
  lines.push(
    `<li class="lc-end">${escape(ui.end)} ${exitTag(main.exitCode)}</li>`,
    '</ol>',
    '</div>'
  );

  return [DIAGRAM_START, '', lines.join('\n'), '', DIAGRAM_END].join('\n');
}
