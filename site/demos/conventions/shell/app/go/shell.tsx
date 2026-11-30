import { homedir } from 'node:os';
import { join } from 'node:path';

import { type CmdProps, Shell } from 'decopin-cli';

export default function ShellChanges({ args }: CmdProps<'go'>) {
  return <Shell.Cd to={join(homedir(), 'projects', args.project)} />;
}
