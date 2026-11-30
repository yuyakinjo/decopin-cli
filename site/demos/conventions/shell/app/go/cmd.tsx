import { type CmdProps, Line } from 'decopin-cli';

export default function Command({ args }: CmdProps<'go'>) {
  return <Line>{`→ ~/projects/${args.project}`}</Line>;
}
