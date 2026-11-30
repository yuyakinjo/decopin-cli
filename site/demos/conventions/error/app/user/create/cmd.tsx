import { type CmdProps, Success } from 'decopin-cli';

export default function Command({ args }: CmdProps<'user/create'>) {
  return <Success>created {args.name}</Success>;
}
