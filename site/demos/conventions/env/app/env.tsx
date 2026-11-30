import { Env, Type, Var } from 'decopin-cli';

export default function DefineEnv() {
  return (
    <Env>
      <Var name="DECOPIN_LOG" default="info">
        <Type.Enum values={['debug', 'info', 'warn', 'error']} />
      </Var>
    </Env>
  );
}
