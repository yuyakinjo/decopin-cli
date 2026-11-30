import { type CmdProps, Success } from 'decopin-cli';

export default function Command({ args }: CmdProps<'deploy'>) {
  return <Success>deploying {args.target}</Success>;
}
