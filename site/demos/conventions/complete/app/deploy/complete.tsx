import type { CompleteProps } from 'decopin-cli';

export default async function Complete({ name }: CompleteProps) {
  if (name !== 'target') return [];
  // stands in for an API call that lists what exists right now
  const targets = [
    { name: 'api', status: 'running' },
    { name: 'web', status: 'running' },
    { name: 'worker', status: 'stopped' },
  ];
  return targets.map((t) => ({ value: t.name, description: t.status }));
}
