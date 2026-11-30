import {
  createInheritedChains,
  type InheritedFilesByDirectory,
  type InheritedRoute,
} from '../chain.ts';

/** not-found.tsx を自分から親へ向かう順に並べる。 */
export function createNotFoundChains(
  routes: readonly InheritedRoute[],
  inherited: InheritedFilesByDirectory
): Map<string, string[]> {
  return createInheritedChains(routes, inherited, 'not-found', 'nearest-first');
}

/**
 * 未知のサブコマンドを受け持つ not-found.tsx (ADR 57)。グループ (配下に
 * コマンドがあるディレクトリ) に置かれたものだけを、ディレクトリで引ける
 * ようにする。ルートの not-found.tsx は `notFound` として別に配線する
 */
export function createGroupNotFounds(
  routes: readonly InheritedRoute[],
  inherited: InheritedFilesByDirectory
): Map<string, string> {
  const groups = new Map<string, string>();
  for (const [dir, files] of inherited) {
    const file = files['not-found'];
    if (dir === '' || file === undefined) continue;
    if (!routes.some((route) => route.name.startsWith(`${dir}/`))) continue;
    groups.set(dir, file);
  }
  return groups;
}
