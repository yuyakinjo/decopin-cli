import { type CmdProps, KeyValue, List } from 'decopin-cli';

export default function Command({ data }: CmdProps<'stats'>) {
  return (
    <>
      <List items={data.files} />
      <KeyValue data={{ total: data.total }} />
    </>
  );
}
