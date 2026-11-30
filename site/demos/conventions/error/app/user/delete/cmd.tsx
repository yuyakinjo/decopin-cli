import { type CmdProps, Success } from 'decopin-cli';

export default function Command({ args }: CmdProps<'user/delete'>) {
  if (args.name === 'admin') throw new Error('admin cannot be deleted');
  return <Success>deleted {args.name}</Success>;
}
