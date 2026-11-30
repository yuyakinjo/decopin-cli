import { type CmdProps, Line } from 'decopin-cli';

export default function Command({ env }: CmdProps<'config'>) {
  return <Line>log: {String(env.DECOPIN_LOG)}</Line>;
}
