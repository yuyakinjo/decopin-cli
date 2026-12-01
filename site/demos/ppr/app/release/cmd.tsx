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
