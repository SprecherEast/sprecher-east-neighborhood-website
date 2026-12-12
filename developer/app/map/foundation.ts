import type { Clusters } from './clusters'
import type { Hierarchy } from './domains'
import type { MapModel } from './model'
import { partId } from './view'

/**
 * The foundation (the owner's decision of 2026-12-06 on #1753): the libraries used across most of the system (React,
 * Next.js and the like) are one node, "Foundation, used everywhere", instead of a line from nearly every area. Its
 * members come from the graph, never from a list kept by hand: a library is in it when more than `FOUNDATION_SHARE`
 * of the areas that use any library use it, unless the dependency rules keep its family in the adapter layers
 * (`MapNode.adapterOnly`, from the architecture model: Payload), whose lines are what the refactoring removes. Its ordinary lines are not drawn; its details list what it holds and
 * who uses it.
 */
export const FOUNDATION_SHARE = 0.5
export const FOUNDATION_ID = 'foundation'
export const FOUNDATION_LABEL = 'Foundation, used everywhere'

export type Foundation = {
  /** The foundation's libraries, by position in `model.nodes`, in the graph's order */
  members: number[]
  has: (part: number) => boolean
  /** The areas whose parts use a library, by key, sorted */
  areasOf: (library: number) => string[]
  /** How many areas use any library */
  areaCount: number
  /** The area that holds the foundation's libraries (the Libraries area), or '' with none */
  area: string
}

const isLibrary = (model: MapModel, part: number) => model.nodes[part].type === 'library'

/** The parts that use a library: each relationship to it but the tree's own. */
export const usersOf = (model: MapModel, library: number) => [
  ...new Set(
    model.incident[library]
      .map((i) => model.edges[i])
      .filter((e) => e.to === library && e.type !== 'contains' && !isLibrary(model, e.from))
      .map((e) => e.from),
  ),
]

const cache = new WeakMap<MapModel, Foundation>()

/** The foundation of a model, worked out once per model. */
export function foundationOf(model: MapModel): Foundation {
  const known = cache.get(model)
  if (known) return known
  const areas = new Map<number, string[]>()
  model.nodes.forEach((_, p) => {
    if (!isLibrary(model, p)) return
    const keys = new Set(
      usersOf(model, p)
        .map((u) => model.moduleOf[u])
        .filter(Boolean),
    )
    areas.set(p, [...keys].sort())
  })
  const areaCount = new Set([...areas.values()].flat()).size
  // a library the rules keep in the adapter layers (Payload) is never the foundation: its lines are what goes
  const members = [...areas]
    .filter(
      ([p, keys]) => keys.length > areaCount * FOUNDATION_SHARE && !model.nodes[p].adapterOnly,
    )
    .map(([p]) => p)
  const set = new Set(members)
  const made: Foundation = {
    members,
    has: (part) => set.has(part),
    areasOf: (library) => areas.get(library) ?? [],
    areaCount,
    area: members.length > 0 ? model.moduleOf[members[0]] : '',
  }
  cache.set(model, made)
  return made
}

/** One library category a group uses: its node's id on the map, its part (-1 for the foundation), how many parts. */
export type CategoryUse = { id: string; part: number; name: string; parts: number }

/**
 * The library categories a group's parts use, the foundation first, then the most used: for each, how many of the
 * group's parts use one of its libraries (a part counts once per category).
 */
export function libraryCategoriesOf(
  model: MapModel,
  clusters: Clusters,
  tree: Hierarchy,
  domain: string,
): CategoryUse[] {
  const f = foundationOf(model)
  const inGroup = (part: number) => tree.domainOf.get(clusters.clusterOf[part]) === domain
  const byCategory = new Map<number, Set<number>>()
  model.nodes.forEach((_, lib) => {
    if (!isLibrary(model, lib)) return
    const at = f.has(lib) ? -1 : model.parent[lib]
    for (const user of usersOf(model, lib).filter(inGroup))
      byCategory.set(at, (byCategory.get(at) ?? new Set()).add(user))
  })
  return [...byCategory]
    .map(([part, users]) => ({
      id: part < 0 ? FOUNDATION_ID : partId(part),
      part,
      name: part < 0 ? FOUNDATION_LABEL : model.nodes[part].name,
      parts: users.size,
    }))
    .sort(
      (a, b) =>
        Number(b.part < 0) - Number(a.part < 0) ||
        b.parts - a.parts ||
        a.name.localeCompare(b.name),
    )
}
