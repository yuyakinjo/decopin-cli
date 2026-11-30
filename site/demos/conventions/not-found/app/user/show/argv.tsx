import { Arg, Argv } from 'decopin-cli';

export default function DefineArgv() {
  return (
    <Argv>
      <Arg name="name" type="string" required />
    </Argv>
  );
}
