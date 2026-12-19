/**
 * 生成された CLI の結合テスト。
 *
 * ビルドは自前でやる。見ているのは「生成物が宣言どおりに動くか」で、
 * build.test.ts には依存しない (どちらが落ちたのか混ざらないように)。
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { build } from '../../src/core/build/index.ts';
import { pipeline } from '../fixtures/pipeline.ts';

const REPO = process.cwd();
let workspace: string;
/** 生成物は 'decopin-cli' を import するので、リポジトリ内に置く */
let workDir: string;
let outPath: string;
/** 生成された entry.ts (--compile の入力) */
let entryPath: string;

beforeAll(async () => {
  workspace = await mkdtemp(join(tmpdir(), 'decopin-runtime-'));
  workDir = await mkdtemp(join(REPO, '.decopin-test-'));
  const result = await build({
    appDir: 'demo/app',
    workDir,
    outDir: join(workspace, 'dist'),
  });
  outPath = result.outPath;
  entryPath = result.files.entry;
});

afterAll(async () => {
  await rm(workspace, { recursive: true, force: true });
  await rm(workDir, { recursive: true, force: true });
});

/** ビルド済みの CLI を別プロセスで実行する */
async function cli(args: string[], input?: string) {
  const proc = Bun.spawn(['bun', outPath, ...args], {
    // input を渡さない場合は空の入力 (端末ではないので TTY 判定は false)
    stdin: new Blob([input ?? '']),
    stdout: 'pipe',
    stderr: 'pipe',
    env: { ...process.env, NO_COLOR: '1' },
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { stdout, stderr, code };
}

describe('app/ の階層がそのままコマンドの階層になり、入れ子も引数なしで辿れる', () => {
  test('app/hello/cmd.tsx が hello で動く', async () => {
    const result = await cli(['hello']);
    expect(result.stdout).toBe('hello, world\n');
    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
  });

  test('ディレクトリの入れ子がサブコマンドになる', async () => {
    const result = await cli(['user', 'list']);
    expect(result.stdout).toBe('USERS\nalice\nbob\n');
    expect(result.code).toBe(0);
  });
});

describe('argv.tsx の宣言どおりに位置引数・オプション・短縮形・既定値・繰り返し・束ねを受け取る', () => {
  test('宣言どおりに位置引数とオプションを受け取る', async () => {
    const result = await cli(['hello', 'Alice', '--loud']);
    expect(result.stdout).toBe('HELLO, ALICE!\n');
    expect(result.code).toBe(0);
  });

  test('短縮形と既定値が効く', async () => {
    const result = await cli(['hello', 'Bob', '-t', '2']);
    expect(result.stdout).toBe('hello, Bob\nhello, Bob\n');
  });

  test('繰り返し指定は配列になる', async () => {
    const result = await cli(['user', 'list', '-n', '1', '--tag', 'x']);
    expect(result.stdout).toBe('USERS\nalice\nfiltered by: x\n');
  });

  test('boolean の alias を束ねられる (-nu)', async () => {
    const bundled = await cli(['count', '-nu'], 'a\n\na\nb\n');
    const separate = await cli(['count', '-n', '-u'], 'a\n\na\nb\n');
    expect(bundled.stdout).toBe('2\n');
    expect(bundled.stdout).toBe(separate.stdout);
    expect(bundled.code).toBe(0);
  });
});

describe('stdin.tsx の宣言どおりに標準入力を lines / text / json として読む', () => {
  test('mode="lines" はパイプした行を数える', async () => {
    const result = await cli(['count'], 'a\nb\n\nc\n');
    expect(result.stdout).toBe('4\n');
    expect(result.code).toBe(0);
  });

  test('stdin とオプションを組み合わせられる', async () => {
    const result = await cli(['count', '--non-empty'], 'a\n\nb\n');
    expect(result.stdout).toBe('2\n');
  });

  test('mode="text" の trim が効く', async () => {
    const result = await cli(['upper'], 'hello\n');
    expect(result.stdout).toBe('HELLO\n');
  });

  test('JSON の構造を宣言どおりに検証する', async () => {
    const result = await cli(
      ['user', 'import'],
      '[{"name":"alice","admin":true},{"name":"bob"}]'
    );
    expect(result.stdout).toBe('USERS\nalice (admin)\nbob\nimported 2\n');
    expect(result.code).toBe(0);
  });
});

describe('宣言に合わない引数・入力は実行せず、理由を stderr に出して exit 2', () => {
  test('検証に失敗すると exit 2 で stderr に理由が出る', async () => {
    const result = await cli(['hello', '--times', '9']);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('--times:');
    expect(result.code).toBe(2);
  });

  test('未知のオプションも exit 2', async () => {
    const result = await cli(['hello', '--nope']);
    expect(result.stderr).toContain('Unknown option: --nope');
    expect(result.code).toBe(2);
  });

  test('非配列オプションの重複は exit 2', async () => {
    const result = await cli(['hello', '-t', '1', '-t', '2']);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('takes only one value');
    expect(result.code).toBe(2);
  });

  test('JSON が構造に合わなければ exit 2', async () => {
    const result = await cli(['user', 'import'], '[{"admin":true}]');
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('does not match the declared structure');
    expect(result.code).toBe(2);
  });

  test('壊れた JSON も exit 2', async () => {
    const result = await cli(['user', 'import'], 'not json');
    expect(result.stderr).toContain('stdin is not valid JSON');
    expect(result.code).toBe(2);
  });
});

describe('--help が宣言から使い方を組み立て、help.tsx があれば足して stdout に exit 0', () => {
  test('--help は宣言から使い方を出して exit 0', async () => {
    const result = await cli(['hello', '--help']);
    expect(result.stdout).toContain('Usage: decopin-cli hello [name]');
    expect(result.stdout).toContain('-l, --loud');
    expect(result.stdout).toContain('-h, --help');
    expect(result.code).toBe(0);
  });

  test('コマンド単位の help.tsx を生成された使い方に足せる', async () => {
    const result = await cli(['count', '--help']);
    expect(result.stdout).toContain('Stdin:');
    expect(result.stdout).toContain('Examples:');
    expect(result.stdout).toContain('| decopin-cli count');
    expect(result.code).toBe(0);
  });

  test('stdin の宣言も使い方に出る', async () => {
    const result = await cli(['count', '--help']);
    expect(result.stdout).toContain('Stdin:');
    expect(result.stdout).toContain('required (pipe something in)');
    expect(result.code).toBe(0);
  });
});

describe('コマンド名が無い・間違っている・グループ止まりのときは、候補か一覧を stderr に出して exit 2', () => {
  test('未知のコマンドは app/not-found.tsx で表示され exit 2', async () => {
    const result = await cli(['helo']);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('no such command: helo');
    expect(result.stderr).toContain('Did you mean');
    expect(result.code).toBe(2);
  });

  test('引数なしはコマンド一覧を stderr に出して exit 2', async () => {
    const result = await cli([]);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('Usage: decopin-cli <command> [options]');
    expect(result.code).toBe(2);
  });

  test('グループ止まりは配下の一覧、--help なら stdout + exit 0', async () => {
    const implicit = await cli(['user']);
    expect(implicit.stdout).toBe('');
    expect(implicit.stderr).toContain('Usage: decopin-cli user <command>');
    expect(implicit.code).toBe(2);

    const explicit = await cli(['user', '--help']);
    expect(explicit.stderr).toBe('');
    expect(explicit.stdout).toContain('Usage: decopin-cli user <command>');
    // app/user/help.tsx の上書きが効く
    expect(explicit.stdout).toContain('users are read from');
    expect(explicit.code).toBe(0);
  });
});

describe('一番近い error.tsx が使われ、無ければ上位を辿り、最後は global-error.tsx に落ちる', () => {
  test('自分の error.tsx が使われ、<Exit> で終了コードを上書きできる', async () => {
    const result = await cli(['crash']);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('crash: the command exploded\n');
    expect(result.code).toBe(42);
  });

  test('上位ディレクトリの error.tsx を継承する', async () => {
    const result = await cli(['user', 'list', '-n', '0']);
    expect(result.stderr).toContain('user: --limit:');
    expect(result.stderr).toContain('Try: user list --help');
    expect(result.code).toBe(2);
  });

  test('error.tsx が無いコマンドは global-error.tsx に落ちる', async () => {
    const result = await cli(['hello', '--times', '99']);
    expect(result.stderr).toContain('Invalid usage: --times:');
    expect(result.stderr).toContain('exit code 2');
    expect(result.code).toBe(2);
  });
});

describe('layout.tsx が出力を包む。失敗したときは layout ごと stderr 側に出す', () => {
  test('layout の見出しが出力を包む', async () => {
    const result = await cli(['user', 'list', '-n', '1', '--tag', 'x']);
    expect(result.stdout).toBe('USERS\nalice\nfiltered by: x\n');
  });

  test('失敗したときは layout ごと stderr 側に出す', async () => {
    const result = await cli(['user', 'list', '-n', '0']);
    // 失敗したときに layout の見出しが stdout に出ると誤解を生む
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('USERS');
    expect(result.code).toBe(2);
  });
});

describe('middleware.tsx が next の前後に割り込め、stdout を汚さずに足せる', () => {
  test('middleware は next の後で stderr に足せる', async () => {
    const result = await cli(['user', 'list', '-n', '1', '--verbose']);
    expect(result.stdout).toBe('USERS\nalice\n');
    expect(result.stderr).toMatch(/took \d+ms/);
    expect(result.code).toBe(0);
  });
});

describe('端末でなければ装飾を落とし、パイプの先で読める出力にする', () => {
  test('パイプ経由では装飾を落とす', async () => {
    const result = await cli(['hello']);
    expect(result.stdout).not.toContain('\x1b[');
  });
});

describe('パイプが詰まっても出力を最後まで書いてから終わる。読み手が先に閉じたら黙って終わる', () => {
  // パイプやソケットのバッファに収まらない大きさを出す。手元の実測では、
  // 修正前に届いていたのは 8KB (ソケット) 〜 128KB (stderr、速い読み手) まで。
  // 引数 1 つは Linux で 128KB までなので、長い名前を --times で繰り返す
  const name = 'x'.repeat(100_000);
  const HELLO = ['hello', name, '--times', '5'];
  const greeting = `hello, ${name}\n`.repeat(5);

  /**
   * CLI の stdout を、シェルのパイプで読み手につなぐ。Bun.spawn の
   * 'pipe' は親がすぐ読むので、詰まった状態を作れない。
   * CLI の終了コードは、読み手に渡さない stderr 側に `exit=<code>` で残す
   */
  function piped(reader: string, command = ['bun', outPath]) {
    return pipeline(`{ "$@"; echo "exit=$?" >&2; } | ${reader}`, [
      'sh',
      ...command,
      ...HELLO,
    ]);
  }

  test('読み手が遅くても全量が届く', async () => {
    const result = await piped('(sleep 0.3; cat)');
    expect(result.stdout.length).toBe(greeting.length);
    expect(result.stdout === greeting).toBe(true);
    expect(result.stderr).toBe('exit=0\n');
  }, 30_000);

  test('読み手が速くても全量が届く', async () => {
    const result = await piped('cat');
    expect(result.stdout.length).toBe(greeting.length);
    expect(result.stdout === greeting).toBe(true);
    expect(result.stderr).toBe('exit=0\n');
  }, 30_000);

  test('stderr も、読み手が遅くても全量が届く', async () => {
    // 未知のコマンドは not-found.tsx が stderr に出す。打った語が長ければ出力も長い。
    // 期待する中身は、書き込みが同期になるファイル宛てで取る
    const words = [name, 'y'.repeat(100_000)];
    const file = join(workspace, 'not-found.txt');
    const direct = await pipeline(
      'bun "$0" "$1" "$2" 2>"$3" >/dev/null; echo "exit=$?"',
      [outPath, ...words, file]
    );
    expect(direct.stdout).toBe('exit=2\n');
    const expected = await Bun.file(file).text();
    expect(expected.length).toBeGreaterThan(200_000);

    const result = await pipeline(
      '{ bun "$0" "$1" "$2" 2>&1 >/dev/null; echo "exit=$?" >&2; } | (sleep 0.3; cat)',
      [outPath, ...words]
    );
    expect(result.stdout.length).toBe(expected.length);
    expect(result.stdout === expected).toBe(true);
    expect(result.stderr).toBe('exit=2\n');
  }, 30_000);

  test('ソケットにつながれていても (子プロセスとして呼ばれた形)、読み手が遅くても全量が届く', async () => {
    // ソケットのバッファはパイプより大きいことがある (Linux の既定は 200KB ほど)。
    // 収まってしまうと詰まらないので、それより大きいことを確かめておく
    expect(greeting.length).toBeGreaterThan(256 * 1024);

    const received = join(workspace, 'socket.txt');
    const proc = Bun.spawn(
      [
        'bun',
        join(REPO, 'test/fixtures/slow-socket.ts'),
        received,
        'bun',
        outPath,
        ...HELLO,
      ],
      { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', timeout: 20_000 }
    );
    const [report, stderr] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(stderr).toBe('');
    expect(JSON.parse(report)).toEqual({ code: 0, stderr: '' });

    const got = await Bun.file(received).text();
    expect(got.length).toBe(greeting.length);
    expect(got === greeting).toBe(true);
  }, 30_000);

  // Setup が勧める AOT (dist/index.js から) と、代わりの手段として残す bytecode
  // (entry.ts から) の両方で確かめる (ADR 12)
  test.each([
    ['--aot', () => outPath],
    ['--bytecode', () => entryPath],
  ] as const)(
    '--compile %s のバイナリでも、読み手が遅くても全量が届く',
    async (flag, input) => {
      const binary = join(workspace, `demo-bin${flag}`);
      const compile = Bun.spawn(
        ['bun', 'build', '--compile', flag, input(), '--outfile', binary],
        { cwd: REPO, stdout: 'ignore', stderr: 'pipe' }
      );
      const [problem, compiled] = await Promise.all([
        new Response(compile.stderr).text(),
        compile.exited,
      ]);
      expect({ compiled, problem: compiled === 0 ? '' : problem }).toEqual({
        compiled: 0,
        problem: '',
      });

      const result = await piped('(sleep 0.3; cat)', [binary]);
      expect(result.stdout.length).toBe(greeting.length);
      expect(result.stdout === greeting).toBe(true);
      expect(result.stderr).toBe('exit=0\n');
    },
    60_000
  );

  test('ファイル宛ては、今までどおり全量を書いて終わる', async () => {
    const file = join(workspace, 'hello.txt');
    const result = await pipeline(
      'out="$1"; shift; bun "$@" >"$out"; echo "exit=$?" >&2',
      ['sh', file, outPath, ...HELLO]
    );
    expect(result.stderr).toBe('exit=0\n');
    expect((await Bun.file(file).text()) === greeting).toBe(true);
  }, 30_000);

  test('stdout が閉じていても、エラーを出さずに終了コードをそのまま返す', async () => {
    const result = await pipeline('bun "$@" >&-; echo "exit=$?" >&2', [
      'sh',
      outPath,
      ...HELLO,
    ]);
    expect(result).toEqual({ stdout: '', stderr: 'exit=0\n', code: 0 });
  }, 30_000);

  test('読み手がすぐ閉じたら、エラーを出さずに終了コードをそのまま返す', async () => {
    const result = await piped('head -c 100 >/dev/null');
    expect(result.stderr).toBe('exit=0\n');
  }, 30_000);

  test('書き残しを待っている間に読み手が閉じても同じ', async () => {
    const result = await piped('(head -c 100 >/dev/null; sleep 0.3)');
    expect(result.stderr).toBe('exit=0\n');
  }, 30_000);

  // タイムアウトは置かない (ADR 54、#101)。時間で切ると遅い読み手で出力が切れる
  test('読み手が読まず閉じもしなければ、閉じるまで待ってからコマンドの終了コードで終わる', async () => {
    // 読み手は 1 秒読まずに居座ってから閉じる。待たずに終わっていれば
    // exit= が先に出る。待っていれば、閉じたことの印のあとに出る
    const result = await piped('(sleep 1; echo "reader closed" >&2)');
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('reader closed\nexit=0\n');
  }, 30_000);

  test.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ])(
    '待っている間も %s では止まる',
    async (signal, expected) => {
      // CLI の pid はファイル越しに渡す。`&` で裏に回すと、非対話のシェルは
      // SIGINT を無視させて起こす (POSIX) ので、CLI は前に置いて exec する。
      // 1 秒後に生きていなければ kill は外れ、exit= はコマンドの 0 になる
      const pidFile = join(workspace, `drain-${signal}.pid`);
      const result = await pipeline(
        [
          'pidfile="$1"; signal="$2"; shift 2',
          '(sleep 1; kill -s "$signal" "$(cat "$pidfile")") &',
          `{ sh -c 'echo $$ >"$0"; exec "$@"' "$pidfile" "$@"; echo "exit=$?" >&2; } | sleep 3`,
        ].join('\n'),
        ['sh', pidFile, signal.slice(3), 'bun', outPath, ...HELLO]
      );
      expect(result.stdout).toBe('');
      // bash はシグナルで終わった子を `Terminated: 15` のように報せるので、末尾だけ見る
      expect(result.stderr).toEndWith(`exit=${expected}\n`);
    },
    30_000
  );
});

describe('コマンドが process.stdout.write() を直接呼んでも、パイプの先に全量が届く', () => {
  // 枠組みは直接の write() の戻り値を見られない。枠組みが同じ先に何も
  // 書かずに終わる形で、修正前は 64KB (遅い読み手) / 128KB (速い読み手) で切れた
  const BIG = `${'x'.repeat(500_000)}\n`;
  /** 当て木のアプリ。キーは app/ からのパス、値は中身 */
  const COMMANDS: Record<string, string> = {
    // 枠組みは何も書かない
    'raw/cmd.tsx': `export default function Command() {
  process.stdout.write(${JSON.stringify(BIG)});
  return null;
}
`,
    // 枠組みは stderr にだけ書く
    'raw-stderr/cmd.tsx': `import { Line, Stderr } from 'decopin-cli';

export default function Command() {
  process.stdout.write(${JSON.stringify(BIG)});
  return (
    <Stderr>
      <Line>note</Line>
    </Stderr>
  );
}
`,
    // 枠組みも stdout に書く (#99 の時点で届いていた形)
    'raw-line/cmd.tsx': `import { Line } from 'decopin-cli';

export default function Command() {
  process.stdout.write(${JSON.stringify(BIG)});
  return <Line>done</Line>;
}
`,
    // 終了コードは変わらない
    'raw-exit/cmd.tsx': `import { Exit } from 'decopin-cli';

export default function Command() {
  process.stdout.write(${JSON.stringify(BIG)});
  return <Exit code={3} />;
}
`,
    // stderr に直接書く
    'raw-err/cmd.tsx': `export default function Command() {
  process.stderr.write(${JSON.stringify(BIG)});
  return null;
}
`,
    // stdout と stderr の両方に直接書く
    'raw-both/cmd.tsx': `export default function Command() {
  process.stdout.write(${JSON.stringify(BIG)});
  process.stderr.write(${JSON.stringify(BIG)});
  return null;
}
`,
    // コマンドが自分で閉じる
    'raw-end/cmd.tsx': `export default function Command() {
  process.stdout.end(${JSON.stringify(BIG)});
  return null;
}
`,
  };

  let rawOut: string;

  beforeAll(async () => {
    // 生成物と同じく、アプリも decopin-cli と tsconfig (JSX) が効く場所に置く
    const appDir = join(workDir, 'raw-app');
    for (const [path, source] of Object.entries(COMMANDS)) {
      await mkdir(join(appDir, dirname(path)), { recursive: true });
      await writeFile(join(appDir, path), source);
    }
    const result = await build({
      appDir,
      workDir: join(workDir, 'raw-work'),
      outDir: join(workspace, 'raw-dist'),
      program: 'raw',
    });
    rawOut = result.outPath;
  });

  /** CLI の stdout を読み手につなぐ。終了コードは stderr 側に `exit=<code>` で残す */
  function piped(command: string, reader: string) {
    return pipeline(`{ bun "$0" "$1"; echo "exit=$?" >&2; } | ${reader}`, [
      rawOut,
      command,
    ]);
  }

  test('枠組みが何も書かずに終わっても、読み手が遅くても全量が届く', async () => {
    const result = await piped('raw', '(sleep 0.3; cat)');
    expect(result.stdout.length).toBe(BIG.length);
    expect(result.stderr).toBe('exit=0\n');
  }, 30_000);

  test('枠組みが何も書かずに終わっても、読み手が速くても全量が届く', async () => {
    const result = await piped('raw', 'cat');
    expect(result.stdout.length).toBe(BIG.length);
    expect(result.stderr).toBe('exit=0\n');
  }, 30_000);

  test('枠組みが stderr にだけ書いて終わっても、全量が届く', async () => {
    const result = await piped('raw-stderr', '(sleep 0.3; cat)');
    expect(result.stdout.length).toBe(BIG.length);
    expect(result.stderr).toBe('note\nexit=0\n');
  }, 30_000);

  test('枠組みが続けて stdout に書く形も、今までどおり全量が届く', async () => {
    const result = await piped('raw-line', '(sleep 0.3; cat)');
    expect(result.stdout === `${BIG}done\n`).toBe(true);
    expect(result.stderr).toBe('exit=0\n');
  }, 30_000);

  test('終了コードはコマンドのまま', async () => {
    const result = await piped('raw-exit', '(sleep 0.3; cat)');
    expect(result.stdout.length).toBe(BIG.length);
    expect(result.stderr).toBe('exit=3\n');
  }, 30_000);

  test('stderr に直接書いた分も、読み手が遅くても全量が届く', async () => {
    const result = await pipeline(
      '{ bun "$0" raw-err 2>&1 >/dev/null; echo "exit=$?" >&2; } | (sleep 0.3; cat)',
      [rawOut]
    );
    expect(result.stdout.length).toBe(BIG.length);
    expect(result.stderr).toBe('exit=0\n');
  }, 30_000);

  test('stdout と stderr が同じパイプでも、片方を閉じてもう片方が切れない', async () => {
    const result = await pipeline(
      '{ bun "$0" raw-both 2>&1; echo "exit=$?" >&2; } | (sleep 0.3; cat)',
      [rawOut]
    );
    expect(result.stdout.length).toBe(BIG.length * 2);
    expect(result.stderr).toBe('exit=0\n');
  }, 30_000);

  test('コマンドが自分で stdout を閉じていても、全量が届いてエラーは出ない', async () => {
    const result = await piped('raw-end', '(sleep 0.3; cat)');
    expect(result.stdout.length).toBe(BIG.length);
    expect(result.stderr).toBe('exit=0\n');
  }, 30_000);

  test('ソケットにつながれていても (子プロセスとして呼ばれた形)、全量が届く', async () => {
    const received = join(workspace, 'raw-socket.txt');
    const proc = Bun.spawn(
      [
        'bun',
        join(REPO, 'test/fixtures/slow-socket.ts'),
        received,
        'bun',
        rawOut,
        'raw',
      ],
      { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', timeout: 20_000 }
    );
    const [report, stderr] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    expect(stderr).toBe('');
    expect(JSON.parse(report)).toEqual({ code: 0, stderr: '' });
    expect((await Bun.file(received).text()).length).toBe(BIG.length);
  }, 30_000);

  test('ファイル宛ては、今までどおり全量を書いて終わる', async () => {
    const file = join(workspace, 'raw.txt');
    const result = await pipeline('bun "$0" raw >"$1"; echo "exit=$?" >&2', [
      rawOut,
      file,
    ]);
    expect(result.stderr).toBe('exit=0\n');
    expect((await Bun.file(file).text()).length).toBe(BIG.length);
  }, 30_000);

  test('stdout が閉じていても、エラーを出さずに終了コードをそのまま返す', async () => {
    const result = await pipeline('bun "$0" raw >&-; echo "exit=$?" >&2', [
      rawOut,
    ]);
    expect(result).toEqual({ stdout: '', stderr: 'exit=0\n', code: 0 });
  }, 30_000);

  test('読み手が先に閉じたら、エラーを出さずに終了コードをそのまま返す', async () => {
    const quick = await piped('raw', 'head -c 100 >/dev/null');
    expect(quick.stderr).toBe('exit=0\n');
    const late = await piped('raw', '(head -c 100 >/dev/null; sleep 0.3)');
    expect(late.stderr).toBe('exit=0\n');
  }, 30_000);
});
