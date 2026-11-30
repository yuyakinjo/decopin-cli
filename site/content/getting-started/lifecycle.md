---
title: Lifecycle
description: The order decopin calls your files in, and where each kind of run leaves it.
---

Every file in `app/` has a fixed place in a run. The diagram follows
`cli user show alice` in an app that has every kind of file. The boxes on the
side show where other runs leave that order, and which files they call from
there.

Paths are relative to `app/`, and the indented part runs inside `next()`.
Options such as `--fail` and `--halt` belong to the sample app: they make
`data.tsx` throw or a middleware stop early.

<!-- lifecycle-diagram:start -->

<div class="lc">
<p class="lc-legend"><span><span class="lc-key lc-conventions"></span>Conventions <small>this command only</small></span><span><span class="lc-key lc-inherited"></span>Inherited <small>from parent directories</small></span><span><span class="lc-key lc-root-only"></span>Root-only <small><code>app/</code> only</small></span></p>
<p class="lc-start"><code class="lc-cmd">cli user show alice</code></p>
<ol class="lc-flow">
<li class="lc-fork">
<span class="lc-fork-title">Leaves the run here</span>
<ul>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli --version</code><span class="lc-exit">exit 0</span></span>
<span class="lc-why">Answered before any command is resolved.</span>
<span class="lc-path"><a class="lc-file lc-root-only" href="/root-only/version/">version.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli nope</code><span class="lc-exit">exit 2</span></span>
<span class="lc-why">An unknown command that matches no group goes to the root <code>not-found.tsx</code>.</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/not-found/">not-found.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user shwo</code><span class="lc-exit">exit 2</span></span>
<span class="lc-why">An unknown command inside <code>user/</code> goes to the nearest group’s <code>not-found.tsx</code>.</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/not-found/">user/not-found.tsx</a></span>
</li>
</ul>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 0">
<a class="lc-file lc-conventions" href="/conventions/argv/">user/show/argv.tsx</a>
<span class="lc-note">Read first. Help, completion and validation all use this declaration.</span>
</li>
<li class="lc-fork">
<span class="lc-fork-title">Leaves the run here</span>
<ul>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user</code><span class="lc-exit">exit 2</span></span>
<span class="lc-why">A group, not a command: its <code>help.tsx</code> lists what is inside.</span>
<span class="lc-path"><a class="lc-file lc-conventions" href="/conventions/help/">user/help.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --help</code><span class="lc-exit">exit 0</span></span>
<span class="lc-why"><code>help.tsx</code> replaces the usage. A replaced help is wrapped by <code>layout.tsx</code>.</span>
<span class="lc-path"><a class="lc-file lc-conventions" href="/conventions/stdin/">user/show/stdin.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-conventions" href="/conventions/help/">user/show/help.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">layout.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">user/layout.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show &lt;Tab&gt;</code><span class="lc-exit">exit 0</span></span>
<span class="lc-why">Tab completion asks <code>complete.tsx</code> for candidates.</span>
<span class="lc-path"><a class="lc-file lc-conventions" href="/conventions/complete/">user/show/complete.tsx</a></span>
</li>
</ul>
</li>
<li class="lc-step lc-root-only" style="--lc-depth: 0">
<a class="lc-file lc-root-only" href="/root-only/env/">env.tsx</a>
<span class="lc-note">Environment variables are validated, then the arguments.</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 0">
<a class="lc-file lc-inherited" href="/inherited/middleware/">middleware.tsx</a> <span class="lc-phase">before next()</span>
<span class="lc-note">The outermost directory goes first.</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 1">
<a class="lc-file lc-inherited" href="/inherited/middleware/">user/middleware.tsx</a> <span class="lc-phase">before next()</span>
<span class="lc-note">Then the next one in. Nothing below runs until <code>next()</code> is called.</span>
</li>
<li class="lc-fork">
<span class="lc-fork-title">Leaves the run here</span>
<ul>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --halt</code><span class="lc-exit">exit 0</span></span>
<span class="lc-why"><code>user/middleware.tsx</code> returns without calling <code>next()</code>. Nothing inside runs, and stdin is left unread.</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/middleware/">middleware.tsx</a> <span class="lc-phase">after next()</span><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">layout.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">user/layout.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-conventions" href="/conventions/shell/">user/show/shell.tsx</a></span>
</li>
</ul>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 2">
<a class="lc-file lc-conventions" href="/conventions/stdin/">user/show/stdin.tsx</a>
<span class="lc-note">stdin is read inside the middleware.</span>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 2">
<a class="lc-file lc-conventions" href="/conventions/data/">user/show/data.tsx</a>
<span class="lc-note">The data is computed before anything is shown.</span>
</li>
<li class="lc-fork">
<span class="lc-fork-title">Leaves the run here</span>
<ul>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --fail</code><span class="lc-exit">exit 1</span></span>
<span class="lc-why"><code>data.tsx</code> throws. Only the closest <code>error.tsx</code> is called.</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/error/">user/error.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">layout.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">user/layout.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --unhandled</code><span class="lc-exit">exit 1</span></span>
<span class="lc-why">Each <code>error.tsx</code> throws as well, so the next one out is called, and finally <code>global-error.tsx</code>.</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/error/">user/error.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/error/">error.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-root-only" href="/root-only/global-error/">global-error.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">layout.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">user/layout.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --missing</code><span class="lc-exit">exit 1</span></span>
<span class="lc-why"><code>notFound()</code> is shown by the closest <code>not-found.tsx</code> alone.</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/not-found/">user/not-found.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --ask</code><span class="lc-exit">exit 2</span></span>
<span class="lc-why"><code>help()</code> prints the usage to stderr, as <code>--help</code> would.</span>
<span class="lc-path"><a class="lc-file lc-conventions" href="/conventions/argv/">user/show/argv.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-conventions" href="/conventions/stdin/">user/show/stdin.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-conventions" href="/conventions/help/">user/show/help.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --json --fail</code><span class="lc-exit">exit 1</span></span>
<span class="lc-why">With <code>--json</code>, a failure skips <code>error.tsx</code> and goes to stderr as JSON.</span>
<span class="lc-path"><span class="lc-none">no file is called</span></span>
</li>
</ul>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 2">
<a class="lc-file lc-conventions" href="/conventions/data/">user/show/output.tsx</a>
<span class="lc-note">The data is checked against its declared shape.</span>
</li>
<li class="lc-fork">
<span class="lc-fork-title">Leaves the run here</span>
<ul>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --json</code><span class="lc-exit">exit 0</span></span>
<span class="lc-why">With <code>--json</code>, the data is printed as is: <code>cmd.tsx</code> and <code>layout.tsx</code> are skipped.</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/middleware/">user/middleware.tsx</a> <span class="lc-phase">after next()</span><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/middleware/">middleware.tsx</a> <span class="lc-phase">after next()</span><span class="lc-arrow">→</span><a class="lc-file lc-conventions" href="/conventions/shell/">user/show/shell.tsx</a></span>
</li>
</ul>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 2">
<a class="lc-file lc-conventions" href="/conventions/cmd/">user/show/cmd.tsx</a>
<span class="lc-note">The view renders, with the data as a prop.</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 1">
<a class="lc-file lc-inherited" href="/inherited/middleware/">user/middleware.tsx</a> <span class="lc-phase">after next()</span>
<span class="lc-note"><code>next()</code> returns, innermost first.</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 0">
<a class="lc-file lc-inherited" href="/inherited/middleware/">middleware.tsx</a> <span class="lc-phase">after next()</span>
<span class="lc-note">The outermost middleware returns last.</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 0">
<a class="lc-file lc-inherited" href="/inherited/layout/">layout.tsx</a>
<span class="lc-note">The output is wrapped, outermost first.</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 0">
<a class="lc-file lc-inherited" href="/inherited/layout/">user/layout.tsx</a>
<span class="lc-note">The inner layout sits inside the outer one.</span>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 0">
<a class="lc-file lc-conventions" href="/conventions/shell/">user/show/shell.tsx</a>
<span class="lc-note">Runs only after a successful exit, then changes the parent shell.</span>
</li>
<li class="lc-end">Done <span class="lc-exit">exit 0</span></li>
</ol>
</div>

<!-- lifecycle-diagram:end -->

## How the diagram stays correct

Nobody draws this diagram. `bun run docs:lifecycle` builds the sample app, runs
every command shown above, and records each file at the moment it is called. A
test fails when the recorded order and this page disagree.

`example.tsx` never runs here: `decopin docs` reads it. For what each file
does, see [Project structure](/getting-started/project-structure/).
