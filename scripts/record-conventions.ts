#!/usr/bin/env bun
/**
 * conventions/* ページ冒頭の before/after 動画を録り直す。方針は
 * site/demos/conventions/README.md
 *
 *   bun scripts/record-conventions.ts              全部
 *   bun scripts/record-conventions.ts cmd          site/demos/conventions/cmd.tape だけ
 *   bun scripts/record-conventions.ts --no-record  build だけ (台本を書く前の下見)
 *
 * site/demos/conventions/<name>/app が after の状態。before は
 * <name>/before/app があればそれ、なければ app から <name>.ts(x) を 1 つ
 * (ダミーの greet/ 以外) 消したもの。両方を
 * .decopin-demo/conventions/<name>/{before,after} に build し、
 * vhs (brew install vhs) で <name>.tape を再生して site/assets/conventions/<name>.mp4 に書き出す。
 * tape の中の cat は色付けのため bat (brew install bat) に置き換えている。
 */
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';

import { build } from '../src/core/build/index.ts';

const ROOT = join(import.meta.dir, '..');
const DEMOS = join(ROOT, 'site/demos/conventions');
const OUT = join(ROOT, '.decopin-demo/conventions');

const args = process.argv.slice(2);
const record = !args.includes('--no-record');
const only = args.filter((arg) => !arg.startsWith('--'));

for (const tool of record ? ['vhs', 'bat'] : []) {
  if (Bun.which(tool) === null) {
    console.error(`${tool} is not installed: brew install ${tool}`);
    process.exit(1);
  }
}

// tape の隠しステップで `. ../../env.sh` する。プロンプト、PATH、cat を揃える
mkdirSync(OUT, { recursive: true });
writeFileSync(
  join(OUT, 'env.sh'),
  `# __PS: プロンプト。shell.tsx の台本は '\\w $ ' にして cd が見えるようにする
__PS=\${__PS:-'$ '}
PS1="$__PS"
__PATH0=$PATH
__n=0
if [ -n "$ZSH_VERSION" ]; then
  # complete.tsx の台本は zsh で録る。補完シムは before/after で同じ中身
  setopt interactive_comments
  precmd() { [ $__n -gt 0 ] && PS1=$'\\n'"$__PS"; __n=1; }
  __use() { cd "$1" && PATH="$PWD/bin:$__PATH0" && rehash && fpath=("$PWD/dist/completions" $fpath) && autoload -Uz compinit && compinit -u; }
else
  # ジョブ制御を切る。vhs の端末では時々 child setpgid の警告が画面に混ざる
  set +m
  # 2 つ目のプロンプトから、コマンドの間に 1 行空ける
  __p() { [ $__n -gt 0 ] && PS1="\\n$__PS"; __n=1; }
  PROMPT_COMMAND=__p
  # before/after の切り替え。bin/ の mycli と decopin を PATH に載せる
  __use() { cd "$1" && PATH="$PWD/bin:$__PATH0" && hash -r; }
fi
# 隠しステップで打つ after への切り替え。打った行は画面から消す。
# 台本ごとの追加の準備は __AFTER に入れておく
__after() { __use ../after && eval "\${__AFTER:-:}"; tput cuu1; tput el; tput cuu1; }
cat() { bat --style=plain --paging=never --color=always --theme="Catppuccin Mocha" "$@"; }
`
);

const names = readdirSync(DEMOS)
  .filter((name) => name.endsWith('.tape'))
  .map((name) => name.replace(/\.tape$/, ''))
  .filter((name) => only.length === 0 || only.includes(name));

/** app から消すと before になるファイル (greet/ はダミーなので数えない) */
function addedFile(name: string): string {
  const app = join(DEMOS, name, 'app');
  // app/<name>.tsx (root-only) も app/user/<name>.tsx (inherited) も拾う
  const found = readdirSync(app, { recursive: true, encoding: 'utf8' })
    .filter((path) => !path.startsWith('greet/'))
    .filter((path) => basename(path).replace(/\.tsx?$/, '') === name)
    .filter((path) => /\.tsx?$/.test(path));
  if (found.length !== 1) {
    console.error(
      `${name}: expected exactly one ${name}.ts(x) under app/, found ${found.length}`
    );
    process.exit(1);
  }
  return found[0]!;
}

for (const name of names) {
  const explicitBefore = join(DEMOS, name, 'before', 'app');
  for (const state of ['before', 'after'] as const) {
    const dir = join(OUT, name, state);
    rmSync(dir, { recursive: true, force: true });
    if (state === 'before' && existsSync(explicitBefore)) {
      cpSync(explicitBefore, join(dir, 'app'), { recursive: true });
    } else {
      cpSync(join(DEMOS, name, 'app'), join(dir, 'app'), { recursive: true });
      if (state === 'before') rmSync(join(dir, 'app', addedFile(name)));
    }
    // シェル関数と補完シムの名前は cwd の package.json の bin から取られる。
    // リポジトリの package.json (bin: decopin) を拾わないよう、その場で build する
    writeFileSync(
      join(dir, 'package.json'),
      `${JSON.stringify({ name: 'mycli', bin: { mycli: 'dist/index.js' } })}\n`
    );
    // その package.json が一番近くなるので、decopin-cli はこのリポジトリを指させる
    mkdirSync(join(dir, 'node_modules'));
    symlinkSync(ROOT, join(dir, 'node_modules/decopin-cli'));
    // cwd を移すと Bun は JSX の設定をそこの tsconfig から読む。
    // include は dev.tape の tsc 用。extends だけだとリポジトリ全体を検査してしまう。
    // 型は decopin dev の既定の置き場 (.decopin/) から読む
    writeFileSync(
      join(dir, 'tsconfig.json'),
      `${JSON.stringify({
        extends: join(ROOT, 'tsconfig.json'),
        include: ['app/**/*', '.decopin/types.d.ts'],
        exclude: [],
      })}\n`
    );
    process.chdir(dir);
    try {
      await build({
        appDir: join(dir, 'app'),
        workDir: join(dir, 'gen'),
        outDir: join(dir, 'dist'),
        program: 'mycli',
      });
    } finally {
      process.chdir(ROOT);
    }
    mkdirSync(join(dir, 'bin'));
    for (const [bin, target] of [
      ['mycli', join(dir, 'dist/index.js')],
      ['decopin', join(ROOT, 'src/cli/bin.ts')],
      ['tsc', join(ROOT, 'node_modules/.bin/tsc')],
    ] as const) {
      // tsc はエラーを 1 件 1 行にする (コード片の引用で画面が溢れる)。
      // tsconfig の pretty は TTY では効かないので、引数で渡す
      const exec =
        bin === 'tsc' ? `"${target}" --pretty false` : `bun "${target}"`;
      writeFileSync(join(dir, 'bin', bin), `#!/bin/sh\nexec ${exec} "$@"\n`);
      chmodSync(join(dir, 'bin', bin), 0o755);
    }
  }

  if (!record) continue;
  console.log(`recording ${name}.tape...`);
  const proc = Bun.spawn(['vhs', join(DEMOS, `${name}.tape`)], {
    cwd: ROOT,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  if ((await proc.exited) !== 0) process.exit(1);
}
