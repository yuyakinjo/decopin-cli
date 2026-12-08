---
title: MCP tools
description: Every command is already an MCP tool. Nothing new to declare.
---

Every command is already an MCP tool. Run the built CLI with the reserved
`__mcp` command and it speaks the Model Context Protocol over stdio, so an
agent host (Claude Code, Claude Desktop, MCP Inspector) can list and call
your commands:

```json
{
  "mcpServers": {
    "mycli": { "command": "mycli", "args": ["__mcp"] }
  }
}
```

Nothing new to declare. The tool definition is derived from what you already
wrote:

| MCP field                 | Comes from                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------ |
| `name`                    | the command path, `user/show` becomes `user_show`                                    |
| `description`             | `<Argv description>`                                                                 |
| `inputSchema`             | `argv.tsx` (plus a `stdin` argument if `stdin.tsx`)                                  |
| `outputSchema`            | `output.tsx`, whether you wrote `Type.*` or valibot                                  |
| `structuredContent`       | `data.tsx` output, wrapped in `{ result: ... }` when needed                          |
| `annotations`             | the build-time effects analysis, see below                                           |
| `_meta` `decopin-cli/env` | the `<Var>` list in `env.tsx`, so a host can read what a call needs before making it |

A valibot schema is walked the same way `Type.*` is, and a part of it that
JSON Schema cannot express becomes `{}` — unconstrained, rather than a
constraint that is not really there. The real gate is still the run-time
check in `output.tsx`.

A call runs the command through the same path as the terminal does:
arguments are validated against `argv.tsx`, middleware runs, `output.tsx`
checks the data, and a failure comes back as `isError: true` with the same
structured payload `--json` prints (`{"error": {"code": "validation", ...}}`),
so the model can read what to fix.

To add another tool, [scaffold a command](/guides/scaffold/) with `gen`,
edit its declarations and implementation, and rebuild the CLI. It becomes
available through the same `__mcp` entry point.

## What is not exposed

A command with [`shell.tsx`](/conventions/shell/) is left out of `tools/list`,
and calling it by name is refused. Its point is to change the parent shell,
and under an MCP host there is no parent shell to change: listing it would let
a model call it, read a successful reply, and never get the `cd`. Half an
effect, silently, is worse than no tool.

A command that uses [`choose()`](/guides/prompts/) stays listed. When the
host supports elicitation, the question goes to the person (see below).
Otherwise it exits 2 with a message naming the argument to pass instead, so the
failure comes back structured and the model can fix the call. Only what would
fail silently is hidden.

## Questions go to the person

When the client declares the `elicitation` capability in `initialize`,
`choose()`, `ask()` and `confirm()` ask through the host instead of failing.
The server sends `elicitation/create` with the prompt as the message and a
form with one field, `value`, and the command continues with the answer.
Nothing new to declare: the question is already in your code.

- `choose()` asks for `{ type: 'string', enum: values }`, with `initial` as the default
- `ask()` asks for `{ type: 'string' }`, with its `default`
- `confirm()` asks for `{ type: 'boolean' }`, with its `default`

If `validate` rejects an `ask()` answer, the server asks again with the
problem added to the message. `ask({ secret: true })` is never sent as a form,
because the protocol forbids requesting sensitive information that way; it
exits 2 as before.

Declining is not "no". If the person declines or cancels, or the host cancels
the call, the command ends with 130 and the tool result is `isError: true`
with `{"error": {"code": "declined", ...}}`, telling the model not to push the
same operation through with an argument. A host that answers the request with
an error is treated like a missing terminal: exit 2 and the hint.

The server keeps reading while it waits, so it still answers `ping`. Tool
calls still run one at a time; a call that arrives meanwhile waits its turn.

This does not prove that a person saw the question. The server cannot tell
whether the host showed the form or let the model fill it in.

The framework's way around `confirm()` is the reserved
[`--yes`](/guides/reserved-options/#--yes-belongs-to-the-framework), so the
server knows which argument to withhold. An option of your own that skips the
question is not withheld. When the host supports elicitation,
no tool takes `yes`, and passing it anyway is refused as an unknown argument.
When it does not, every tool takes `yes` (a boolean), since without it a
command may have no way through `confirm()`.

## Progress from `<Dynamic>`

A [`<Dynamic>`](/guides/dynamic-component/) island reports to the host while
the call runs. When the `tools/call` request carries `_meta.progressToken`,
each value from the source becomes a `notifications/progress` with the frame
as plain text in `message` and a count in `progress` (no `total`: the island
does not know its length). Nothing new to declare.

- At most one notification per second. The first frame goes out at once; the
  latest frame within a window goes out when the window ends
- A frame identical to the last one sent is skipped
- When the island settles, frames not yet sent are dropped, and nothing is
  sent after the call's response

The settled frame goes into the tool result, in document order between the
static lines around it, so the model reads what the terminal would have kept.
This happens with or without a progress token. Commands with `data.tsx` still
return only their JSON.

Progress is for the host's UI. The model does not see it, and whether or how
it is shown depends on the host. Put anything the model should act on in the
final frame or the declared output.

## Annotations come from analysis, not assertion

Annotations are not something you assert. `decopin build` counts which side
effects each command can reach (file writes, network, spawning, mutating the
process) and the server sends a hint only when the analysis found nothing:
`readOnlyHint` and `destructiveHint: false` only when writes, spawning,
process mutation and network all came back empty; `openWorldHint: false` only
when network and spawning did. The count covers every file the command
loads: its own files, the layouts, middleware and error handlers around it,
and the root `env.tsx`.

The analysis counts a name where it appears, not how it is called:
`const write = Bun.write` counts the same as `Bun.write(...)`, and code
inside a template literal counts like any other code. What it cannot follow,
it does not guess at. An `eval`, an `import()` or `require()` with a computed
path, an import it could not resolve, `Bun` or `process` passed around as a
value, a Bun API or Node module it has no entry for: each of these makes the
command `unknown`, no hints are sent, and the host falls back to the
protocol's conservative defaults.

A hint is still a hint, not a sandbox. The analysis reads names, not values.
It does not follow a function handed to other code, a member picked with a
computed key on some other object, or a global that was reassigned. It is
there to keep honest code from being mislabelled, not to stop a command that
is trying to hide what it does. The raw verdicts ride along in each tool's
`_meta` under `decopin-cli/effects`, so a host that wants its own policy can
read `none` / `detected` / `unknown` per category instead of trusting the
hints.

When a command does reach something, `decopin build` shows the import chain
that gets there, so you know what to change:

```
Effects reachable (? = analysis gave up):
  publish: fs.read
    fs.read: app/publish/data.tsx -> Bun.which
```

## --strict-effects

To refuse what the analysis could not read, build with `--strict-effects`:
any command it had to give up on (`eval`, `new Function`, a computed
`import()`, an import Bun cannot resolve, an API it has no entry for) fails
the build, with the chain that led there. A command that genuinely needs one
of those can opt out by exporting `unsafeEval = true` from its `cmd.tsx`, the
same way `skipLayout` works. It still builds, its verdicts stay `unknown`,
and it gets no hints. There is no way to declare effects by hand: the point
is that nobody has to.

The server has no dependencies: it is a few hundred lines of newline-delimited
JSON-RPC, because that is all stdio MCP needs.

## Output and input compatibility

Object output schemas keep their original shape. Other output schemas (including
unions and schemas whose output shape cannot be determined) are exported as an
object with a required `result` property; both structured content and its text
representation use that wrapper. Without an output declaration, only non-object
results are wrapped. The terminal's `--json` output stays unchanged.

JSON stdin accepts JSON values directly, including strings and `null`. Valibot
stdin declarations export their input structure; fields with defaults can be
omitted. Nullable output fields retain `null` in their exported schema. Regular
expressions with flags are omitted because JSON Schema cannot preserve those
flags; runtime validation still applies.

Tool names must be unique after normalization and truncation. A collision, such
as `user/show` and `user_show`, fails the build with both route names. The MCP
server also refuses listing and calls when a manually supplied route table has
a collision.
