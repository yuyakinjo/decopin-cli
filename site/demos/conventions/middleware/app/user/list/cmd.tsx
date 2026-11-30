import { Line } from 'decopin-cli';

export default async function Command() {
  await Bun.sleep(120); // stands in for the real work
  return (
    <>
      <Line>alice</Line>
      <Line>bob</Line>
    </>
  );
}
