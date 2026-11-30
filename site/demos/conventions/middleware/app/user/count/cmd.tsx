import { Line } from 'decopin-cli';

export default async function Command() {
  await Bun.sleep(40); // stands in for the real work
  return <Line>2 users</Line>;
}
