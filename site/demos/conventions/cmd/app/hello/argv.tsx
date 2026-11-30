import { Arg, Argv } from 'decopin-cli';

export default function DefineArgv() {
  return (
    <Argv description="Greet someone.">
      <Arg name="name" type="string" default="world" />
    </Argv>
  );
}
