import { type ErrorProps, Line, Text } from 'decopin-cli';

export default function GlobalError({ error, exitCode }: ErrorProps) {
  return (
    <>
      <Line>
        <Text bold color="red">
          {error.kind === 'validation' ? 'Invalid usage' : 'Unexpected error'}
        </Text>
        {': '}
        {error.issues[0] ?? error.message}
      </Line>
      <Line>
        <Text dim>exit code {exitCode}</Text>
      </Line>
    </>
  );
}
