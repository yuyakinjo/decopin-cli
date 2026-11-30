import { type CmdProps, Line } from 'decopin-cli';

export default function Command({ stdin }: CmdProps<'upper'>) {
  return <Line>{(stdin ?? 'nothing piped').toUpperCase()}</Line>;
}
