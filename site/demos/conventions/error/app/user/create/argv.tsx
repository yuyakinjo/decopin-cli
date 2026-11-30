import { Arg, Argv, Type } from 'decopin-cli';

export default function DefineArgv() {
  return (
    <Argv>
      <Arg name="name" required>
        <Type.String minLength={3} />
      </Arg>
    </Argv>
  );
}
