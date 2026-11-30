// before の build を通すためだけのコマンド (cmd.tsx が 1 つも無いと build が失敗する)
import { Line } from 'decopin-cli';

export default function Command() {
  return <Line>hi</Line>;
}
