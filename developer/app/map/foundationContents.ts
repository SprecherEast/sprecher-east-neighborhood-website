import type { Clusters } from './clusters'
import { itemOf, libraryGroup, type ContentGroup, type ContentItem } from './contents'
import type { Hierarchy } from './domains'
import {
  FOUNDATION_ID,
  FOUNDATION_LABEL,
  foundationOf,
  usersOf,
  type CategoryUse,
} from './foundation'
import { kindOf } from './kinds'
import type { MapModel } from './model'

const parts = (n: number) => `${n} ${n === 1 ? 'part' : 'parts'}`

/**
 * The foundation's details: the libraries it holds (each with its version and how many areas use it), then who uses
 * them, area by area, the busiest first.
 */
export function foundationContents(
  model: MapModel,
  clusters: Clusters,
  tree: Hierarchy,
): ContentGroup[] {
  const f = foundationOf(model)
  const users = new Map<string, Set<number>>()
  for (const lib of f.members)
    for (const user of usersOf(model, lib)) {
      const key = model.moduleOf[user]
      users.set(key, (users.get(key) ?? new Set()).add(user))
    }
  const name = (key: string) =>
    clusters.byKey.get(key)?.label ?? model.modules.find((m) => m.key === key)?.label ?? key
  const areas = [...users]
    .sort(([a, x], [b, y]) => y.size - x.size || name(a).localeCompare(name(b)))
    .map(([key, set]) => {
      const own = tree.areaPart.get(key)
      return {
        part: own ?? -1,
        name: name(key),
        kind: kindOf(own === undefined ? 'module' : model.nodes[own].type).key,
        file: own === undefined ? '' : model.nodes[own].path,
        side: parts(set.size),
      }
    })
  return [
    libraryGroup(model, 'foundation', f.members, (p) => `${f.areasOf(p).length} areas`),
    { key: 'foundation-users', title: 'Used by', items: areas },
  ]
}

/** The foundation as a row of a list, which a click picks. */
export const foundationRow = (side: string): ContentItem => ({
  part: -1,
  node: FOUNDATION_ID,
  name: FOUNDATION_LABEL,
  kind: kindOf('library').key,
  file: 'package.json',
  side,
})

/** A group's library categories as rows: each category (the foundation first) and how many of its parts use it. */
export function categoryGroup(model: MapModel, uses: readonly CategoryUse[]): ContentGroup {
  return {
    key: 'library-categories',
    title: 'Library categories',
    items: uses.map((u) =>
      u.part < 0
        ? foundationRow(parts(u.parts))
        : { ...itemOf(model, u.part, parts(u.parts)), name: u.name },
    ),
  }
}
