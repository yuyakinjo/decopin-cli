import { type CmdProps, Line, Text } from 'decopin-cli';

const RAINBOW = ['red', 'yellow', 'green', 'cyan', 'blue', 'magenta'] as const;

export default function Command({ args, options }: CmdProps<'hello'>) {
  const message = options.loud
    ? `HELLO, ${args.name.toUpperCase()}!`
    : `hello, ${args.name}`;
  const characters =
    options.style === 'rainbow'
      ? Array.from(
          new Intl.Segmenter().segment(message),
          ({ segment }) => segment
        )
      : undefined;

  return (
    <>
      {Array.from({ length: options.times }, (_, index) => (
        <Line key={index}>
          {characters ? (
            characters.map((character, position) => (
              <Text
                key={`${character}-${position}`}
                color={RAINBOW[position % RAINBOW.length]}
              >
                {character}
              </Text>
            ))
          ) : (
            <Text bold={options.style === 'bold'}>{message}</Text>
          )}
        </Line>
      ))}
    </>
  );
}
