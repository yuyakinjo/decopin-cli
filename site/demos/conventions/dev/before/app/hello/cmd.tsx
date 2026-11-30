import { Line } from 'decopin-cli';

export default function Command({ args, options }) {
  return <Line>{`hello, ${args.name} ×${options.times}`}</Line>;
}
