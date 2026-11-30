import { Br, type HelpProps, Line, Text } from 'decopin-cli';

export default function Help({ auto, program, command }: HelpProps) {
  return (
    <>
      {auto}
      <Br />
      <Line>
        <Text bold>Examples:</Text>
      </Line>
      <Line>{`  ${program} ${command} decopin --times 3`}</Line>
    </>
  );
}
