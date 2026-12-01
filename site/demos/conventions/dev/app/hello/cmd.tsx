import { type CmdProps, Line } from 'decopin-cli';

export default function Command({ args, options }: CmdProps<'hello'>) {
  return <Line>{`hello, ${args.name} ×${options.times}`}</Line>;
}
