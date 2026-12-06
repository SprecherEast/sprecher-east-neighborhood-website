import type { Clusters } from './clusters'
import type { Hierarchy } from './domains'
import type { MapModel } from './model'
import type { MapFinding, MapTarget } from './types'

/**
 * MOCKUP (#1708): the To remove and To build layers as the map reads them. Each finding is placed on the part whose
 * file or folder holds its file (the longest match), and so in that part's area; each port in the area that holds
 * it. A domain adds up its areas.
 */

/** The build guard L3 counts (`server-only`), which phase three takes out of use cases: shown apart. */
export const BUILD_GUARDS = ['server-only']

export type LayerCounts = {
  breaks: number
  places: number
  files: number
  generated: number
  guards: number
  /** Ports still to build */
  ports: number
  /** Ports that exist already */
  portsExisting: number
}

export type LayerIndex = {
  /** Findings by area key */
  findingsOf: Map<string, MapFinding[]>
  /** Ports by area key, from the scanner's targets list */
  portsOf: Map<string, MapTarget[]>
  /** The counts of an area (`c:key`) or a domain (`m:key`) */
  countsOf: (id: string) => LayerCounts | undefined
  /** The findings of an area or a domain */
  findingsFor: (id: string) => MapFinding[]
  portsFor: (id: string) => MapTarget[]
}

const NONE: LayerCounts = {
  breaks: 0,
  places: 0,
  files: 0,
  generated: 0,
  guards: 0,
  ports: 0,
  portsExisting: 0,
}

export function measure(findings: readonly MapFinding[], ports: readonly MapTarget[]): LayerCounts {
  return {
    breaks: findings.length,
    places: new Set(findings.map((f) => f.place)).size,
    files: new Set(findings.map((f) => f.file)).size,
    generated: findings.filter((f) => f.generated).length,
    guards: findings.filter((f) => BUILD_GUARDS.includes(f.target)).length,
    ports: ports.filter((p) => !p.exists).length,
    portsExisting: ports.filter((p) => p.exists).length,
  }
}

export function buildLayerIndex(model: MapModel, clusters: Clusters, tree: Hierarchy): LayerIndex {
  const byPath = new Map<string, number>()
  model.nodes.forEach((node, i) => {
    if (node.path && node.type !== 'port' && !byPath.has(node.path)) byPath.set(node.path, i)
  })
  const partOf = (file: string): number | undefined => {
    for (let at = file; at.length > 0; at = at.slice(0, Math.max(0, at.lastIndexOf('/')))) {
      const hit = byPath.get(at)
      if (hit !== undefined) return hit
      if (!at.includes('/')) break
    }
    return undefined
  }
  const findingsOf = new Map<string, MapFinding[]>()
  for (const f of model.graph.findings ?? []) {
    const part = partOf(f.file)
    if (part === undefined) continue
    const key = clusters.clusterOf[part]
    findingsOf.set(key, [...(findingsOf.get(key) ?? []), f])
  }
  const portsOf = new Map<string, MapTarget[]>()
  for (const t of model.graph.targets ?? []) {
    const at = model.index.get(t.id)
    if (at === undefined) continue
    const key = clusters.clusterOf[at]
    portsOf.set(key, [...(portsOf.get(key) ?? []), t])
  }
  const areasOf = (id: string): string[] => {
    if (id.startsWith('c:')) return [id.slice(2)]
    if (id.startsWith('m:')) return tree.domains.find((d) => d.key === id.slice(2))?.clusters ?? []
    return []
  }
  const findingsFor = (id: string) => areasOf(id).flatMap((k) => findingsOf.get(k) ?? [])
  const portsFor = (id: string) => areasOf(id).flatMap((k) => portsOf.get(k) ?? [])
  return {
    findingsOf,
    portsOf,
    findingsFor,
    portsFor,
    countsOf: (id) => {
      const counts = measure(findingsFor(id), portsFor(id))
      return counts.breaks + counts.ports > 0 ? counts : NONE
    },
  }
}

/** The findings of a set grouped by rule, in the record's order, the generated and the build-guard ones apart. */
export function groupFindings(findings: readonly MapFinding[], order: readonly string[]) {
  const generated = findings.filter((f) => f.generated)
  const guards = findings.filter((f) => !f.generated && BUILD_GUARDS.includes(f.target))
  const rest = findings.filter((f) => !f.generated && !BUILD_GUARDS.includes(f.target))
  const rules = new Map<string, MapFinding[]>()
  for (const f of rest) rules.set(f.rule, [...(rules.get(f.rule) ?? []), f])
  const rank = (id: string) => {
    const i = order.indexOf(id)
    return i < 0 ? order.length : i
  }
  return {
    rules: [...rules].sort(([a], [b]) => rank(a) - rank(b)),
    generated,
    guards,
  }
}

/**
 * The relationships of each layer, for its switch: a line to build counts on To build only; a line that breaks a
 * rule on its own layer and on To remove.
 */
export function countLayerLines(model: MapModel): Map<string, number> {
  const counts = new Map<string, number>()
  const add = (layer: string) => counts.set(layer, (counts.get(layer) ?? 0) + 1)
  for (const edge of model.edges) {
    add(edge.status === 'to-build' ? 'to-build' : edge.layer)
    if (edge.status === 'to-remove') add('to-remove')
  }
  return counts
}
