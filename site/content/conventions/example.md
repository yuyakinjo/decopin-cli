---
title: example.tsx
description: Declare runnable examples; decopin docs runs them and pastes the output.
---

<video src="/assets/conventions/example.mp4" controls autoplay muted loop playsinline aria-label="Without app/hello/example.tsx, decopin docs has no Examples section. Once it is added, the examples are run and their output is pasted into the document."></video>

`decopin docs` turns `app/` into a command reference: every command, how to
call it, and — for commands that declare examples — what they actually print.
The examples are declared in `example.tsx` next to the command:

```tsx
// app/hello/example.tsx
import type { CommandExample } from 'decopin-cli';

export default function Example(): CommandExample[] {
  return [
    { args: ['world'], description: 'the shortest form' },
    { args: ['world', '--times', '3'], description: 'repeat the greeting' },
  ];
}
```

Each entry is the argv you would type after the command name, plus an optional
one-line `description`. Nothing else is needed: the name, the arguments and the
options are already declared in `cmd.tsx` and `argv.tsx`.

## Generating the document

```sh
decopin docs                 # write Markdown to stdout
decopin docs --out DOCS.md   # write it to a file
decopin docs --no-run        # skip the examples, document the usage only
decopin docs --format json   # the same reference as JSON, for other tools
decopin docs --format html --out docs/index.html
```

## Formats

| `--format`     | What you get                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| `md` (default) | Markdown with a linked command list, ready to commit next to the code                                       |
| `text`         | The terminal view: each command shown exactly as its `--help`, colored only when stdout is a terminal       |
| `html`         | One self-contained page: no scripts, no external CSS or fonts, follows the reader's light / dark setting    |
| `json`         | Data for other tools: usage, arguments and options with both the help label and a JSON Schema, and examples |

Every format is written from the same collected data, so the examples run once
and print the same output whichever format you pick. All of this happens at
build time: the CLI you ship does not contain any of it, and its bundle size
does not change.

## JSON output

`--format json` writes the same content as the Markdown, shaped for programs
that build something else from it (a site, man pages, a tool list). Each
command has `path` (the words you type), `command`, `description`, `usage`,
`args`, `options` and `examples`. Every argument and option carries `type`, the
name that help shows, and `schema`, a JSON Schema built the same way as the
MCP `inputSchema`. Hidden options are left out, as in the Markdown.

For a `hello` command with a `name` argument (no description) and a `--times` option, running the two examples above gives this (the second example is cut):

```json
{
  "program": "cli",
  "commands": [
    {
      "path": ["hello"],
      "command": "cli hello",
      "description": "Greet someone.",
      "usage": "cli hello [name] [-t, --times <number>]",
      "args": [
        {
          "name": "name",
          "required": false,
          "variadic": false,
          "default": "world",
          "type": "string",
          "schema": { "type": "string" }
        }
      ],
      "options": [
        {
          "name": "times",
          "alias": "t",
          "required": false,
          "default": 1,
          "type": "number",
          "schema": { "type": "integer", "minimum": 1, "maximum": 5 }
        }
      ],
      "examples": [
        {
          "command": "cli hello world",
          "args": ["hello", "world"],
          "description": "the shortest form",
          "ran": true,
          "exitCode": 0,
          "output": "hello, world ×1\n"
        }
      ]
    }
  ]
}
```

An example that was not run (`--no-run`) has `"ran": false` and no `exitCode`
or `output`, so it never reads as a success. Fields without a value are left
out rather than set to `null`.

Commands without an `example.tsx` are documented but **never executed**.
Generating a document should not be a way to trigger side effects, so only what
you declared is run.

## Failing examples

An example that exits non-zero is not an error in the generator. Its exit code
and output are written into the document as a failure, and the rest of the
document is produced as usual — a stale example is easier to notice when it is
visible in the docs than when it stops the build.
