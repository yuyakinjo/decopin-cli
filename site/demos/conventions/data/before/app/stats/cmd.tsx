import { KeyValue, List } from 'decopin-cli';

export default function Command() {
  const files = ['README.md', 'package.json'];
  return (
    <>
      <List items={files} />
      <KeyValue data={{ total: files.length }} />
    </>
  );
}
