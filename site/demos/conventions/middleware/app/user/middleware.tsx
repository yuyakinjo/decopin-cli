import { Line, type MiddlewareProps, Stderr, Text } from 'decopin-cli';

export default async function Middleware({ next }: MiddlewareProps) {
  const started = performance.now();
  const output = await next();
  return (
    <>
      {output}
      <Stderr>
        <Line>
          <Text dim>took {Math.round(performance.now() - started)}ms</Text>
        </Line>
      </Stderr>
    </>
  );
}
