import { Arg, Argv } from 'decopin-cli';

export default function DefineArgv() {
  return (
    <Argv description="Deploy a target.">
      <Arg name="target" type="string" required />
    </Argv>
  );
}
