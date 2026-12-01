<!-- lifecycle-diagram:start -->

<div class="lc">
<p class="lc-legend"><span><span class="lc-key lc-conventions"></span>Conventions <small>そのコマンドだけ</small></span><span><span class="lc-key lc-inherited"></span>Inherited <small>親ディレクトリから継承</small></span><span><span class="lc-key lc-root-only"></span>Root-only <small><code>app/</code> 直下だけ</small></span></p>
<p class="lc-start"><code class="lc-cmd">cli user show alice</code></p>
<ol class="lc-flow">
<li class="lc-fork">
<span class="lc-fork-title">ここで分かれる</span>
<ul>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli --version</code><span class="lc-exit">exit 0</span></span>
<span class="lc-why">コマンドを解決する前に答える。</span>
<span class="lc-path"><a class="lc-file lc-root-only" href="/root-only/version/">version.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli nope</code><span class="lc-exit">exit 2</span></span>
<span class="lc-why">どのグループにも当たらない未知のコマンドは、ルートの <code>not-found.tsx</code> へ。</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/not-found/">not-found.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user shwo</code><span class="lc-exit">exit 2</span></span>
<span class="lc-why"><code>user/</code> の中の未知のコマンドは、いちばん近いグループの <code>not-found.tsx</code> へ。</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/not-found/">user/not-found.tsx</a></span>
</li>
</ul>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 0">
<a class="lc-file lc-conventions" href="/conventions/argv/">user/show/argv.tsx</a>
<span class="lc-note">最初に読む。help・補完・検証のどれもがこの宣言を使う。</span>
</li>
<li class="lc-fork">
<span class="lc-fork-title">ここで分かれる</span>
<ul>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user</code><span class="lc-exit">exit 2</span></span>
<span class="lc-why">コマンドではなくグループ。その <code>help.tsx</code> が中身を並べる。</span>
<span class="lc-path"><a class="lc-file lc-conventions" href="/conventions/help/">user/help.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --help</code><span class="lc-exit">exit 0</span></span>
<span class="lc-why"><code>help.tsx</code> が使い方を差し替える。差し替えた help は <code>layout.tsx</code> に包まれる。</span>
<span class="lc-path"><a class="lc-file lc-conventions" href="/conventions/stdin/">user/show/stdin.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-conventions" href="/conventions/help/">user/show/help.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">layout.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">user/layout.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show &lt;Tab&gt;</code><span class="lc-exit">exit 0</span></span>
<span class="lc-why">Tab 補完は <code>complete.tsx</code> に候補を聞く。</span>
<span class="lc-path"><a class="lc-file lc-conventions" href="/conventions/complete/">user/show/complete.tsx</a></span>
</li>
</ul>
</li>
<li class="lc-step lc-root-only" style="--lc-depth: 0">
<a class="lc-file lc-root-only" href="/root-only/env/">env.tsx</a>
<span class="lc-note">環境変数を検証し、続けて引数を検証する。</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 0">
<a class="lc-file lc-inherited" href="/inherited/middleware/">middleware.tsx</a> <span class="lc-phase">next() の前</span>
<span class="lc-note">いちばん外側のディレクトリから入る。</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 1">
<a class="lc-file lc-inherited" href="/inherited/middleware/">user/middleware.tsx</a> <span class="lc-phase">next() の前</span>
<span class="lc-note">次に内側へ。<code>next()</code> を呼ぶまで、ここから下は動かない。</span>
</li>
<li class="lc-fork">
<span class="lc-fork-title">ここで分かれる</span>
<ul>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --halt</code><span class="lc-exit">exit 0</span></span>
<span class="lc-why"><code>user/middleware.tsx</code> が <code>next()</code> を呼ばずに返す。内側は何も動かず、標準入力も読まれない。</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/middleware/">middleware.tsx</a> <span class="lc-phase">next() の後</span><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">layout.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">user/layout.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-conventions" href="/conventions/shell/">user/show/shell.tsx</a></span>
</li>
</ul>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 2">
<a class="lc-file lc-conventions" href="/conventions/stdin/">user/show/stdin.tsx</a>
<span class="lc-note">標準入力は middleware の内側で読む。</span>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 2">
<a class="lc-file lc-conventions" href="/conventions/data/">user/show/data.tsx</a>
<span class="lc-note">表示より先にデータを確定する。</span>
</li>
<li class="lc-fork">
<span class="lc-fork-title">ここで分かれる</span>
<ul>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --fail</code><span class="lc-exit">exit 1</span></span>
<span class="lc-why"><code>data.tsx</code> が投げる。呼ばれるのはいちばん近い <code>error.tsx</code> だけ。</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/error/">user/error.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">layout.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">user/layout.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --unhandled</code><span class="lc-exit">exit 1</span></span>
<span class="lc-why"><code>error.tsx</code> 自身も投げると外側のものへ、最後は <code>global-error.tsx</code> へ。</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/error/">user/error.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/error/">error.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-root-only" href="/root-only/global-error/">global-error.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">layout.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/layout/">user/layout.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --missing</code><span class="lc-exit">exit 1</span></span>
<span class="lc-why"><code>notFound()</code> は、いちばん近い <code>not-found.tsx</code> 1 つだけが表示する。</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/not-found/">user/not-found.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --ask</code><span class="lc-exit">exit 2</span></span>
<span class="lc-why"><code>help()</code> は <code>--help</code> と同じ使い方を stderr に出す。</span>
<span class="lc-path"><a class="lc-file lc-conventions" href="/conventions/argv/">user/show/argv.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-conventions" href="/conventions/stdin/">user/show/stdin.tsx</a><span class="lc-arrow">→</span><a class="lc-file lc-conventions" href="/conventions/help/">user/show/help.tsx</a></span>
</li>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --json --fail</code><span class="lc-exit">exit 1</span></span>
<span class="lc-why"><code>--json</code> のときの失敗は <code>error.tsx</code> を通らず、JSON で stderr へ。</span>
<span class="lc-path"><span class="lc-none">ファイルは呼ばれない</span></span>
</li>
</ul>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 2">
<a class="lc-file lc-conventions" href="/conventions/data/">user/show/output.tsx</a>
<span class="lc-note">データが宣言した形どおりかを検査する。</span>
</li>
<li class="lc-fork">
<span class="lc-fork-title">ここで分かれる</span>
<ul>
<li class="lc-run">
<span class="lc-head"><code class="lc-cmd">cli user show alice --json</code><span class="lc-exit">exit 0</span></span>
<span class="lc-why"><code>--json</code> のときはデータをそのまま出す。<code>cmd.tsx</code> と <code>layout.tsx</code> は飛ばす。</span>
<span class="lc-path"><a class="lc-file lc-inherited" href="/inherited/middleware/">user/middleware.tsx</a> <span class="lc-phase">next() の後</span><span class="lc-arrow">→</span><a class="lc-file lc-inherited" href="/inherited/middleware/">middleware.tsx</a> <span class="lc-phase">next() の後</span><span class="lc-arrow">→</span><a class="lc-file lc-conventions" href="/conventions/shell/">user/show/shell.tsx</a></span>
</li>
</ul>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 2">
<a class="lc-file lc-conventions" href="/conventions/cmd/">user/show/cmd.tsx</a>
<span class="lc-note">データを props に受け取ってビューを描く。</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 1">
<a class="lc-file lc-inherited" href="/inherited/middleware/">user/middleware.tsx</a> <span class="lc-phase">next() の後</span>
<span class="lc-note"><code>next()</code> が内側から順に戻る。</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 0">
<a class="lc-file lc-inherited" href="/inherited/middleware/">middleware.tsx</a> <span class="lc-phase">next() の後</span>
<span class="lc-note">いちばん外側の middleware が最後に戻る。</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 0">
<a class="lc-file lc-inherited" href="/inherited/layout/">layout.tsx</a>
<span class="lc-note">出力を外側から包む。</span>
</li>
<li class="lc-step lc-inherited" style="--lc-depth: 0">
<a class="lc-file lc-inherited" href="/inherited/layout/">user/layout.tsx</a>
<span class="lc-note">内側の layout は外側の layout の中に収まる。</span>
</li>
<li class="lc-step lc-conventions" style="--lc-depth: 0">
<a class="lc-file lc-conventions" href="/conventions/shell/">user/show/shell.tsx</a>
<span class="lc-note">成功したときだけ動き、親シェルを変える。</span>
</li>
<li class="lc-end">終了 <span class="lc-exit">exit 0</span></li>
</ol>
</div>

<!-- lifecycle-diagram:end -->
