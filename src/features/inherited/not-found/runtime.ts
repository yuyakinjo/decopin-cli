import type { Presentation } from '../../../core/runtime/override.ts';
import {
  type NotFoundProps,
  presentNotFound,
} from '../../conventions/not-found/runtime.tsx';

/** 最も近い継承 not-found.tsx で notFound() の結果を表示する。 */
export function presentInheritedNotFound(
  loaders: readonly (() => Promise<unknown>)[] | undefined,
  props: NotFoundProps
): Promise<Presentation> {
  return presentNotFound(loaders?.[0], props);
}

/**
 * 未知のサブコマンドを受け持つ not-found.tsx。`group` から親へ向かって、
 * 最初に置かれているものを返す。グループに 1 つも無ければ undefined
 * (呼び出し側がルートの not-found.tsx に落とす)。ADR 57
 */
export function nearestGroupNotFound(
  loaders: Readonly<Record<string, () => Promise<unknown>>> | undefined,
  group: string
): (() => Promise<unknown>) | undefined {
  if (loaders === undefined) return undefined;
  const parts = group === '' ? [] : group.split('/');
  for (let length = parts.length; length > 0; length -= 1) {
    const dir = parts.slice(0, length).join('/');
    // `constructor` のようなグループ名で Object.prototype を拾わない
    if (Object.hasOwn(loaders, dir)) return loaders[dir];
  }
  return undefined;
}
