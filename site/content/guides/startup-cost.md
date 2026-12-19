---
title: Startup cost
description: The number that matters when a CLI replaces a shell alias.
---

The point of this framework is replacing shell aliases, so startup is the
number that matters. Measured with
[hyperfine](https://github.com/sharkdp/hyperfine) 2.0.0 on macOS (arm64,
Homebrew Bun 1.5.0), using the 12-command `demo/app` on December 20, 2026. Like the CI benchmark, each command uses
`--shell=none --warmup 20 --runs 50` and `NO_COLOR=1`. `hello world` parses
argv, validates it against `argv.tsx`, and renders JSX:

| What                                      | Mean ± stddev | Peak memory | Size      |
| ----------------------------------------- | ------------- | ----------- | --------- |
| `zsh -c "echo hello"` (floor)             | 2.1 ± 0.1 ms  | 2.8 MiB     | —         |
| empty `--bytecode` binary (runtime floor) | 6.2 ± 0.9 ms  | 9.1 MiB     | 139.50 MB |
| empty `--aot` binary (runtime floor)      | 5.8 ± 0.2 ms  | 9.8 MiB     | 53.29 MB  |
| `bun dist/index.js` (unminified)          | 13.9 ± 0.2 ms | 18.4 MiB    | 220.25 KB |
| `bun build --compile`                     | 13.0 ± 0.2 ms | 17.3 MiB    | 139.71 MB |
| `bun build --compile --bytecode`          | 8.3 ± 0.4 ms  | 16.5 MiB    | 141.56 MB |
| `bun build --compile --aot`               | 7.0 ± 0.2 ms  | 17.4 MiB    | 58.60 MB  |

Sizes use decimal KB/MB. Three runs, the second in reverse order, agreed
within 0.8 ms on every row; the table shows the third. These local results are
a snapshot, not a performance guarantee.

`--aot` compiles the app to machine code at build time, and is what
[Setup](/getting-started/setup/#distributing) recommends. Subtracting each
runtime floor, this app's own share is about 2.0 ms with bytecode and 1.2 ms
with AOT. The gap is wider on Linux: on a GitHub Actions `ubuntu-latest` runner
the same command took 10.8 ms with bytecode and 7.3 ms with AOT. Peak memory
did not drop with AOT here. The binary is smaller because `--aot` leaves out
runtime APIs it can tell the app never reaches.

Bytecode remains the fallback for cross-compiling, which `--aot` cannot do.
Bytecode refuses any module with a top-level await, so the generated entry avoids one —
see
[`src/core/build/codegen.ts`](https://github.com/yuyakinjo/decopin-cli/blob/main/src/core/build/codegen.ts).

To reproduce the app measurements:

```sh
bun run build
bun build --compile dist/index.js --outfile /tmp/decopin-compiled
bun build --compile --bytecode dist/index.js --outfile /tmp/decopin-bytecode
bun build --compile --aot dist/index.js --outfile /tmp/decopin-aot
NO_COLOR=1 hyperfine --shell=none --warmup 20 --runs 50 \
  'bun dist/index.js hello world' \
  '/tmp/decopin-compiled hello world' \
  '/tmp/decopin-bytecode hello world' \
  '/tmp/decopin-aot hello world'
```

The empty-binary floors use `process.exit(0);` compiled with `--compile --bytecode`
and `--compile --aot`. `bun run bench` provides a separate per-command
breakdown; CI measures AOT-compiled startup and the runtime floor, plus the
minified `hello-app` bundle size.
