/**
 * `<Dynamic>` の source から、時間で変わる値の列とは別に「最後の結果」を
 * 取り出すための道具。
 */

/** `withResult` が受け取る source。generator か、AbortSignal から generator を作る関数 */
export type ResultSource<T, R> =
  | AsyncGenerator<T, R, undefined>
  | ((signal: AbortSignal) => AsyncGenerator<T, R, undefined>);

/**
 * generator の return 値を Promise として取り出す。
 *
 * 1 つ目は `<Dynamic source>` に渡す source。2 つ目は source が尽きたときに
 * generator の return 値で解決する Promise。島より後ろに置いた Promise は
 * 島が終わってから await されるので、結果を静的な出力 (stdout) に使える。
 *
 * source が throw したときは Promise を reject せず、未解決のままにする。
 * 島が失敗すれば後ろのノードは評価されないので待ち続けることはなく、
 * reject すると `result.then(...)` で作られた派生の Promise が
 * unhandled rejection になってエラーが二重に出るため
 */
export function withResult<T, R>(
  source: ResultSource<T, R>
): readonly [
  source: (signal: AbortSignal) => AsyncGenerator<T, void, undefined>,
  result: Promise<R>,
] {
  const { promise, resolve } = Promise.withResolvers<R>();

  async function* tracked(
    signal: AbortSignal
  ): AsyncGenerator<T, void, undefined> {
    const generator = typeof source === 'function' ? source(signal) : source;
    // yield* は中の値をそのまま流し、尽きたら中の return 値を返す
    resolve(yield* generator);
  }

  return [tracked, promise] as const;
}
