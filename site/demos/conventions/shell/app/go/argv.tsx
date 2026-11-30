import { Arg, Argv } from 'decopin-cli';

export default function DefineArgv() {
  return (
    <Argv description="Jump to a project.">
      <Arg name="project" type="string" required />
    </Argv>
  );
}
