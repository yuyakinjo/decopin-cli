---
title: Dynamic component
description: Static by default. Opt a region in to repainting over time with <Dynamic>.
---

![mycli deploy: the progress line repaints in place between two static lines](/assets/ppr/deploy.gif)

Output is static by default. When part of it should update over time, a
progress display, a step counter, opt in with `<Dynamic>`. Time is passed
as a stream of values: hand it an async generator, and render a frame from
the latest value.

We call this **Partial Repainting**: the document streams, and dynamic
islands repaint in place. It is the CLI counterpart of Next.js Partial
Prerendering, same acronym, same "static by default, dynamic opt-in"
stance, but a terminal has no build-time render, and the island is redrawn
many times rather than filled once, so the P stands for repainting.

```tsx
import { Dynamic, Line, ProgressBar, Spinner } from 'decopin-cli';

interface Progress {
  step: string;
  done: number;
}

const STEPS = ['building', 'testing', 'pushing'];

async function* deploySteps(): AsyncGenerator<Progress> {
  for (const [done, step] of STEPS.entries()) {
    yield { step, done };
    await Bun.sleep(1200); // stands in for the real work
  }
  yield { step: 'released', done: STEPS.length };
}

export default function Command() {
  return (
    <>
      <Line>deploy started</Line>
      <Dynamic source={deploySteps()} interval={80}>
        {(progress) => (
          <Line>
            <Spinner />{' '}
            <ProgressBar value={progress.done} max={STEPS.length} width={16} />{' '}
            {progress.step}
          </Line>
        )}
      </Dynamic>
      <Line>all done</Line>
    </>
  );
}
```

Running it in a terminal: the first and last lines are printed once, and only
the line between them is redrawn as each value arrives.

## How the document streams

The document streams top to bottom: static parts flush as soon as they are
reached, the `<Dynamic>` region repaints in place until its source is
exhausted, then the last frame stays put and the rest of the document
follows. `interval` (ms) repaints even without a new value, for frames that
read the clock.

## Several lines at once

A frame can be any number of lines. Each new value redraws the whole island,
so a list of parallel tasks updates as one block, and whatever follows it
waits until the source is done.

```tsx
import { Dynamic, Line, ProgressBar, Spinner } from 'decopin-cli';

interface File {
  name: string;
  kb: number;
  got: number;
}

const FILES = [
  { name: 'app.js', kb: 180 },
  { name: 'vendor.js', kb: 420 },
  { name: 'styles.css', kb: 60 },
];
const TOTAL_KB = FILES.reduce((sum, file) => sum + file.kb, 0);

async function* download(): AsyncGenerator<File[]> {
  let files: File[] = FILES.map((file) => ({ ...file, got: 0 }));
  while (files.some((file) => file.got < file.kb)) {
    files = files.map((file) => ({
      ...file,
      got: Math.min(file.kb, file.got + 6 + Math.random() * 12),
    }));
    yield files;
    await Bun.sleep(60); // stands in for the real transfer
  }
}

export default function Command() {
  return (
    <>
      <Line>fetching {FILES.length} files</Line>
      <Dynamic source={download()} interval={80}>
        {(files) => (
          <>
            {files.map((file) => (
              <Line key={file.name}>
                {file.got < file.kb ? <Spinner /> : '✓'}{' '}
                <ProgressBar value={file.got} max={file.kb} width={20} />{' '}
                {file.name.padEnd(10)} {Math.round(file.got)}/{file.kb} KB
              </Line>
            ))}
          </>
        )}
      </Dynamic>
      <Line>downloaded {TOTAL_KB} KB</Line>
    </>
  );
}
```

![mycli download: three progress bars repaint together, then the summary line follows](/assets/ppr/download.gif)

## Cancelling the source

Pass a function instead of an iterable to receive the island's
`AbortSignal`. It is called when the island is reached, and the signal is
aborted when the island ends: the source settles, a frame throws, or the
process receives SIGHUP, SIGINT or SIGTERM while stderr is a TTY. Hand it to `fetch`,
`Bun.spawn` or anything else that waits, so a source stuck on a slow call
still gets to run its `finally`.

```tsx
import { Dynamic, Line } from 'decopin-cli';

async function* watchJob(signal: AbortSignal): AsyncGenerator<string> {
  while (true) {
    const res = await fetch('https://example.com/job', { signal });
    const { state } = (await res.json()) as { state: string };
    yield state;
    if (state === 'done') return;
  }
}

export default function Command() {
  return (
    <Dynamic source={(signal) => watchJob(signal)}>
      {(state) => <Line>{state}</Line>}
    </Dynamic>
  );
}
```

## Using the result

A source can end with a value of its own: whatever the async generator
`return`s, such as the version a deploy released. `withResult` hands it back
as a promise alongside the source. Place the promise after the island, at the
top level of the output, and it is awaited once the island settles, so what it
renders is static output on stdout.

```tsx
import { Dynamic, Line, ProgressBar, Spinner, withResult } from 'decopin-cli';

interface Progress {
  step: string;
  done: number;
}

interface Release {
  version: string;
  seconds: number;
}

const STEPS = ['building', 'testing', 'pushing'];

async function* deploySteps(): AsyncGenerator<Progress, Release> {
  const started = Date.now();
  for (const [done, step] of STEPS.entries()) {
    yield { step, done };
    await Bun.sleep(1200); // stands in for the real work
  }
  yield { step: 'released', done: STEPS.length };
  return { version: 'v1.4.0', seconds: (Date.now() - started) / 1000 };
}

export default function Command() {
  const [source, release] = withResult(deploySteps());
  return (
    <>
      <Line>deploy started</Line>
      <Dynamic source={source} interval={80}>
        {(progress) => (
          <Line>
            <Spinner />{' '}
            <ProgressBar value={progress.done} max={STEPS.length} width={16} />{' '}
            {progress.step}
          </Line>
        )}
      </Dynamic>
      {release.then(({ version, seconds }) => (
        <Line>
          released {version} in {seconds.toFixed(1)}s
        </Line>
      ))}
    </>
  );
}
```

![mycli release: the progress line repaints, then the released version follows on stdout](/assets/ppr/release.gif)

Nothing is reassigned: the frames read each value as it arrives, and the line
after the island reads the final one. The callback can return `<Exit>` too,
to set the exit code from the result.

`withResult` also takes a function of an `AbortSignal`, like `source` does, and
passes the island's signal through. If the source throws, the island's error is
the one reported: the promise never settles, and nothing after the island is
rendered.

## Where the region lives

The region lives on **stderr**, following the Unix convention for progress
decoration (like curl and cargo), so `cli deploy | tee log` stays clean:
stdout carries only the static document. When stderr is not a TTY (pipes,
CI), intermediate frames are skipped entirely and only the final frame is
written once.

Under an [MCP host](/guides/mcp/) there is no
stderr to look at: frames go to the host as progress notifications, and the
final frame goes into the tool result.

Redirecting stdout to a file makes this visible: the progress line still
animates in the terminal, while the file receives only the static lines.

![mycli deploy > deploy.log: the progress stays on screen, and deploy.log holds only the two static lines](/assets/ppr/redirect.gif)

While the island is live, frames taller than the terminal are trimmed to fit,
keeping the tail (the latest lines) and replacing the dropped head with a
single `… (N more lines)` marker. Once the source settles, the final frame is
written in full, so the settled output matches what a pipe would receive.

`<Dynamic>` must sit at the top level of the command output, not inside
`<Line>`, `<Box>`, `<Columns>`, or `<Indent>`.

## Spinner and ProgressBar

`<Spinner>` and `<ProgressBar>` are ordinary inline components, so compose
them inside a `<Line>` with anything else. The spinner advances on each
repaint rather than reading the clock, which keeps frames a pure function of
their input: the same input always renders the same output, and animation
falls out of the repaint loop (pair it with `interval`). In static output a
spinner simply shows its first frame. Both fall back to ASCII (`|/-\\`, `#-`)
when the terminal is not UTF-8.
