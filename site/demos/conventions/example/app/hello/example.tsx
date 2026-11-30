import type { CommandExample } from 'decopin-cli';

export default function Example(): CommandExample[] {
  return [
    { args: ['world'], description: 'the shortest form' },
    { args: ['world', '--times', '3'], description: 'repeat the greeting' },
  ];
}
