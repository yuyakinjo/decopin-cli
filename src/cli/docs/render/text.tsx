/**
 * `decopin docs --format text`。端末でそのまま読む形。
 *
 * コマンドごとの節は `--help` と同じ `<Help>` で描く。ここで別に組むと、
 * 一覧で見た呼び方と `<cmd> --help` で見た呼び方が少しずつずれていく。
 * 色は端末に出すときだけ付く (NO_COLOR とパイプの判定はレンダラーのもの)
 */
import { Br, Line, Text } from '../../../core/components/index.ts';
import type { Renderable } from '../../../core/jsx/types.ts';
import { render } from '../../../core/renderer/render.ts';
import type { RenderOptions } from '../../../core/renderer/render.ts';
import { visibleControls } from '../../../core/text.ts';
import { Help } from '../../../features/conventions/help/runtime.tsx';
import type { CommandDoc, DocsResult } from '../document.ts';
import { displayName } from './shared.ts';

function Examples({ doc }: { doc: CommandDoc }): Renderable {
  if (doc.runs.length === 0) return null;
  return (
    <>
      <Br />
      <Line>
        <Text bold>Examples:</Text>
      </Line>
      {doc.runs.map((run, index) => (
        <>
          {index === 0 ? null : <Br />}
          {run.description === undefined ? null : (
            <Line>
              {'  '}
              <Text dim># {run.description}</Text>
            </Line>
          )}
          <Line>
            {'  '}
            <Text color="cyan">$ {run.command}</Text>
          </Line>
          {run.skipped ? (
            <Line>
              {'  '}
              <Text dim>(not run)</Text>
            </Line>
          ) : null}
          {/* 失敗を成功に見せない。終了コードは 0 でないときだけ出す */}
          {!run.skipped && run.exitCode !== 0 ? (
            <Line>
              {'  '}
              <Text color="red">failed (exit {String(run.exitCode)})</Text>
            </Line>
          ) : null}
          {run.skipped
            ? null
            : // 例の出力をそのまま端末に流すと、中の制御文字が読む人の端末を
              // 動かせる。改行だけ残して見える表記にする (ADR 51)
              outputLines(run.output).map((line) => (
                <Line>
                  {'  '}
                  {visibleControls(line)}
                </Line>
              ))}
        </>
      ))}
    </>
  );
}

function outputLines(output: string): string[] {
  if (output === '') return [];
  const lines = output.split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

function Reference({ program, commands }: DocsResult): Renderable {
  const titles = commands.map((doc) => displayName(program, doc.name));
  const width = Math.max(0, ...titles.map((title) => title.length));
  return (
    <>
      <Line>
        <Text bold>{program}</Text>
      </Line>
      <Br />
      <Line>
        <Text bold>Commands:</Text>
      </Line>
      {commands.map((doc, index) => (
        <Line>
          {'  '}
          {/* 説明が無い行は詰めない (行末に空白を残さない) */}
          {doc.description === undefined ? (
            <Text color="cyan">{titles[index]}</Text>
          ) : (
            <>
              <Text color="cyan">
                {(titles[index] as string).padEnd(width)}
              </Text>
              {`  ${doc.description}`}
            </>
          )}
        </Line>
      ))}
      {commands.map((doc, index) => (
        <>
          <Br />
          <Line>
            <Text bold underline>
              {titles[index]}
            </Text>
          </Line>
          <Br />
          <Help program={program} command={doc.name} spec={doc.spec} />
          <Examples doc={doc} />
        </>
      ))}
    </>
  );
}

export async function renderText(
  result: DocsResult,
  options: RenderOptions = {}
): Promise<string> {
  const { stdout } = await render(<Reference {...result} />, options);
  return stdout;
}
