import { Line, type NotFoundProps, Text } from 'decopin-cli';

export default function NotFound({
  what,
  requested,
  suggestion,
}: NotFoundProps) {
  return (
    <>
      <Line>
        <Text color="yellow">?</Text> no {what} named {requested}
      </Line>
      <Line>{`  try: ${suggestion ?? '(nothing close)'}`}</Line>
    </>
  );
}
