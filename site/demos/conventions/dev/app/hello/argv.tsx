import { Arg, Argv, type ArgvDefinition, Option, Type } from 'decopin-cli';

export default function DefineArgv(): ArgvDefinition {
  return (
    <Argv description="Greet someone.">
      <Arg name="name" type="string" default="world" />
      <Option name="times" alias="t" default={1}>
        <Type.Number min={1} max={5} integer />
      </Option>
    </Argv>
  );
}
