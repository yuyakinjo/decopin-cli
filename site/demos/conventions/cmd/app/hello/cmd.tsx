import { type CmdProps, Line, Text } from 'decopin-cli';

export default function Command({ args }: CmdProps<'hello'>) {
  return (
    <Line>
      <Text bold color="green">
        hello, {args.name}
      </Text>
    </Line>
  );
}
