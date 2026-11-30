# conventions の before/after 動画

`site/content/{conventions,inherited,root-only}/*` の各ページ冒頭に置く動画の作り方。
どのセクションの動画もここ (`site/demos/conventions/`) と `site/assets/conventions/` に置く。
convention ファイルを **足す前と足した後で、同じコマンドの出力がどう変わるか**
を見せて、説明を読む前にそのファイルの役割をつかんでもらう。

## ページへの載せ方

- 本文の一番上 (frontmatter の直後、最初の段落の前) に置き、既存の本文はその下に続ける
- mp4 を `<video>` で埋め込む。開くと GIF のように無音でループし、再生バーで止めたり戻したりできる

  ```html
  <video
    src="/assets/conventions/<name>.mp4"
    controls
    autoplay
    muted
    loop
    playsinline
    aria-label="..."
  ></video>
  ```

- `aria-label` には before と after で何が変わるかを文で書く
- 英語は `site/content/<section>/<name>.md`、日本語は
  `site/i18n/ja/<section>/<name>.ts` の `blocks` に、video の行を丸ごとキーにして入れる

## 画面の流れ

1. **before**: 今の状態を確かめ (`ls app/<cmd>`)、対象のコマンドを実行する
2. **追加**: `# add app/<cmd>/<file>` のコメント行で、ファイルを足したことを示す
3. **中身**: `cat app/<cmd>/<file>` で中身を見せる
4. **after**: before と同じコマンドを同じ順に打ち、差を見せる

- before と after で打つコマンドは同じにする。違いは足したファイル 1 つだけにする
  (どうしても他のファイルも変わる場合は、`# add` の行でそう書く)
- その convention を足すと自動で変わる副作用 (cmd.tsx なら `--help` の一覧) も、両方で見せる
- 見せるコードは短く保つ。ページの最初のコード例と同じか、その縮小版にする

## 見た目

- vhs で録る。Theme `Catppuccin Mocha` / FontSize 18 / Width 960 / Padding 24 / TypingSpeed 45ms
- プロンプトは `$ `。コマンドの間は 1 行空け、先頭には空行を入れない
- `cat` は bat に置き換えて色を付ける (配色は Catppuccin Mocha)
- 高さは、最後のフレームで 1 行目が切れず、下に大きな余白が残らない値にする。
  mp4 (h264) は奇数の高さを書き出せないので偶数にする
- 最後の結果が出たら 10 秒止めてからループさせる
- 絶対パス、ユーザー名、スタックトレースは映さない。before から after への切り替えは
  隠しステップで `__after` と打つ。打った行は `__after` 自身が画面から消す
  (隠しステップの行が長くて折り返すと 1 行しか消えないので、長い準備は `__AFTER` に入れる)

## ファイルの置き方

```
site/demos/conventions/<name>/app/          after の状態のアプリ
site/demos/conventions/<name>/before/app/   (任意) before の状態のアプリ
site/demos/conventions/<name>.tape          台本
site/assets/conventions/<name>.mp4          出力
```

- before は、`before/app` が無ければ `app` から `<name>.ts(x)` を 1 つ消したもの (どの深さでもよい。
  root-only は `app/<name>.tsx`、inherited は `app/user/<name>.tsx`)。
  `greet/` は build を通すためだけのダミーで、消す対象から外れる
- 録画スクリプトが `.decopin-demo/conventions/env.sh` を書く。tape はまず隠しステップで
  `cd .decopin-demo/conventions/<name>/before && . ../../env.sh && __use . && clear`
  を打つ。これでプロンプト、空行、`cat`、PATH 上の `mycli` と `decopin` が揃う
- 各状態のディレクトリには録画スクリプトが `package.json` (`bin: mycli`) を置いてから build する。
  シェル関数と補完シムの名前は cwd の `package.json` から取られるため

台本ごとの調整は、隠しステップで `. ../../env.sh` より前に変数を置いて行う。

| 変数 / 設定       | 使いどころ                                                                   |
| ----------------- | ---------------------------------------------------------------------------- |
| `__PS='\w $ '`    | shell.tsx。cd したことがプロンプトで見えるようにする (`HOME` も状態の場所に) |
| `__AFTER='...'`   | after に切り替えた直後に追加で実行するコマンド                               |
| `Set Shell "zsh"` | complete.tsx。補完シムは zsh 用。env.sh は zsh でも同じに振る舞う            |

## 個別の判断

- **cmd.tsx**: cmd.tsx が 1 つも無いと build が失敗するので、ダミーの `greet` を置く
- **data.tsx**: data.tsx を足すと cmd.tsx も `data` を読む形に変わるので、`before/app` を別に置き、
  `# add` の行に `(cmd.tsx now reads data)` と書く
- **example.tsx**: `decopin docs` の全文は長いので、`grep -A 19 '### Examples'` で差の出る節だけ見せる。
  before は何も出ない
- **inherited (layout / middleware / error)**: 継承されることを見せるため、`app/user/` の下に
  コマンドを 2 つ置き、`app/user/<file>` を 1 つ足すと両方が変わるところを見せる
- **middleware.tsx**: コマンドに `Bun.sleep` を入れて、`took 0ms` にならないようにする
- **not-found.tsx**: `app/user/not-found.tsx` に置き、`notFound()` (`user show alcie`) と未知のサブコマンド
  (`user shwo`) の両方が変わるところを見せる。グループの外の `mycli nope` は組み込みの表示のまま (ADR 57)
- **env.tsx**: env.tsx が無いと `env` prop は空なので、何を設定しても `undefined` になる
- **dev (`decopin dev --annotate`)**: convention ではないが、同じ録画の仕組みに載せる。
  ページの先頭ではなく、getting-started/setup の該当段落の直後に置く。
  dev は before のコピーをその場で書き換えるので `__after` に切り替えず、`decopin dev --annotate` を
  走らせて Ctrl+C で止め、同じ `cat` と `tsc` を打ち直す。`after/app` は書き換えた結果を bun fmt で整えたものにしておく
  (録画後に `diff -r .decopin-demo/conventions/dev/{before,after}/app` で、import の並び以外に差が無いことを確かめる)。
  `tsc` のために、録画スクリプトは各状態に `include` を絞った tsconfig と `bin/tsc` (`--pretty false`) を置く
- **complete.tsx**: 補完の一覧は Enter や Ctrl+C で消えるので、最後のフレームに before の結果は残らない。
  after は一覧を出したまま終える

## 録り方

```sh
bun run record:conventions <name>               # 録画 (vhs と bat が要る)
bun run record:conventions <name> --no-record   # build だけ。台本を書く前に出力を下見する
```

録ったら最後のフレームを抜き出して目で確かめ、`bun run site` で載り方を確かめる。

```sh
ffmpeg -sseof -0.1 -i site/assets/conventions/<name>.mp4 -frames:v 1 last.png
```
