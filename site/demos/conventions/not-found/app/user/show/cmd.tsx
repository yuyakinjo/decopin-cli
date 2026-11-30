import { type CmdProps, Line } from 'decopin-cli';

export default function Command({ data }: CmdProps<'user/show'>) {
  return <Line>{data.name}</Line>;
}
