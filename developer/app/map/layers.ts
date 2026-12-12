import type { Clusters } from './clusters'
import type { Hierarchy } from './domains'
import type { MapModel, ModelEdge } from './model'
import type { MapFinding, MapTarget } from './types'
import { partId, type ViewInput, type ViewNode } from './view'

/**
 * The To remove and To build layers as the map reads them (#1709, decision 0026 3.3). A finding is rolled up by the
 * scanner's own fields: its `group` (a domain of the map) and its `area` (an area of the map, when the map draws one),
 * never by matching its file to a part, so every group adds up to the scanner's total. What counts is the scanner's:
 * the map adds and leaves out nothing.
 */

/** A few words for each rule, for its row; the full sentence shows when the row is opened. */
export const RULE_NAMES: Record<string, string> = {
  G6: 'Kernel imports nothing',
  G7: 'Design system: no Payload',
  G9: 'Generated types in data',
  G10: 'Shell: platform exports',
  L1: 'Domain imports nothing',
  L2: 'No Payload in the domain',
  L3: 'Application layer: no framework',
  L4: 'Application layer: storage port',
  L6: 'Data access: no React',
  L8: 'No flow in CMS hooks',
  L10: 'Screens: no data access',
  L12: 'Entry file: no data',
  D2: 'Declared links to areas',
  D3: 'No other areas’ tables',
}

export type LayerCounts = {
  /** Violations: one per rule a location violates */
  violations: number
  /** Distinct locations (an import, a call, a field) */
  locations: number
  files: number
  rules: number
  /** Violations a one-line change removes (the scanner's `quickFix`) */
  quickFixes: number
  /** Ports still to build */
  ports: number
  portsExisting: number
}

export type LayerIndex = {
  /** The counts of the root, an area (`c:key`), a domain (`m:key`) or a part (`p<n>`) */
  countsOf: (id: string) => LayerCounts
  /** Every finding of the root, an area, a domain or a part */
  findingsFor: (id: string) => MapFinding[]
  portsFor: (id: string) => MapTarget[]
  /** The map node a finding is counted on: its area (`c:key`), else its group (`m:key`) */
  areaOf: (f: MapFinding) => string
  /** The folder part that owns each finding (none for a finding outside every folder part) */
  owners: ReadonlyMap<MapFinding, number>
  /** The rules that draw a line on the map; the others are violations inside one part */
  rulesWithLines: ReadonlySet<string>
}

export function measure(findings: readonly MapFinding[], ports: readonly MapTarget[]): LayerCounts {
  return {
    violations: findings.length,
    locations: new Set(findings.map((f) => f.location)).size,
    files: new Set(findings.map((f) => f.file)).size,
    rules: new Set(findings.map((f) => f.rule)).size,
    quickFixes: findings.filter((f) => f.quickFix).length,
    ports: ports.filter((p) => !p.exists).length,
    portsExisting: ports.filter((p) => p.exists).length,
  }
}

export function buildLayerIndex(model: MapModel, clusters: Clusters, tree: Hierarchy): LayerIndex {
  const findings = model.graph.findings ?? []
  const targets = model.graph.targets ?? []
  /** The area of the map a finding's own area names, if the map draws one: a business area, else a platform area. */
  const areaKey = (group: string, area: string | null) => {
    if (!area) return null
    const key = group === 'business' ? `module:${area}` : `platform-area:${area}`
    return clusters.byKey.has(key) ? key : null
  }
  const portArea = (t: MapTarget) => {
    const at = model.index.get(t.id)
    return at === undefined ? null : clusters.clusterOf[at]
  }
  const portGroup = (t: MapTarget) => {
    const key = portArea(t)
    return key === null ? t.group : (tree.domainOf.get(key) ?? t.group)
  }
  const owners = ownersOf(model, findings)
  const findingsFor = (id: string): MapFinding[] => {
    if (id === 'root') return findings
    if (id.startsWith('m:')) return findings.filter((f) => f.group === id.slice(2))
    if (id.startsWith('c:')) return findings.filter((f) => areaKey(f.group, f.area) === id.slice(2))
    // a part counts only the violations it owns: the folder part (a layer, an area, a feature) nearest the file
    if (id.startsWith('p')) return findings.filter((f) => owners.get(f) === Number(id.slice(1)))
    return []
  }
  const portsFor = (id: string): MapTarget[] => {
    if (id === 'root') return targets
    if (id.startsWith('m:')) return targets.filter((t) => portGroup(t) === id.slice(2))
    if (id.startsWith('c:')) return targets.filter((t) => portArea(t) === id.slice(2))
    // a port shows itself, with the violations it replaces
    if (id.startsWith('p'))
      return targets.filter((t) => model.index.get(t.id) === Number(id.slice(1)))
    return []
  }
  const rulesWithLines = new Set(
    model.edges.filter((e) => e.status === 'to-remove').flatMap((e) => e.rules ?? []),
  )
  return {
    owners,
    areaOf: (f) => {
      const key = areaKey(f.group, f.area)
      return key === null ? `m:${f.group}` : `c:${key}`
    },
    countsOf: (id) => measure(findingsFor(id), portsFor(id)),
    findingsFor,
    portsFor,
    rulesWithLines,
  }
}

/** The node types that own a folder of files: a part of these types counts the violations in its own files. */
const FOLDER_TYPES = new Set(['layer', 'module', 'platform-area', 'feature'])

/**
 * The part that owns each finding: the folder part whose folder holds the file most closely (a layer before the area
 * at the same folder). A layer at an area's own folder (its entry files) owns only the files directly in it. A port,
 * a block or a screen owns none, so a part's count is never a folder's total.
 */
export function ownersOf(
  model: MapModel,
  findings: readonly MapFinding[],
): Map<MapFinding, number> {
  const folders = model.nodes
    .map((n, i) => ({ i, type: n.type, folder: n.path.replace(/\/README\.md$/, '') }))
    .filter((n) => FOLDER_TYPES.has(n.type) && n.folder !== '')
  const areaFolders = new Set(
    folders.filter((n) => n.type === 'module' || n.type === 'platform-area').map((n) => n.folder),
  )
  const out = new Map<MapFinding, number>()
  for (const f of findings) {
    let best: { i: number; score: number } | null = null
    for (const n of folders) {
      if (!f.file.startsWith(`${n.folder}/`)) continue
      const direct = !f.file.slice(n.folder.length + 1).includes('/')
      if (n.type === 'layer' && areaFolders.has(n.folder) && !direct) continue
      const score = n.folder.length * 2 + (n.type === 'layer' ? 1 : 0)
      if (!best || score > best.score) best = { i: n.i, score }
    }
    if (best) out.set(f, best.i)
  }
  return out
}

/** The findings of a set grouped by rule, in the record's order. */
export function groupFindings(findings: readonly MapFinding[], order: readonly string[]) {
  const rules = new Map<string, MapFinding[]>()
  for (const f of findings) rules.set(f.rule, [...(rules.get(f.rule) ?? []), f])
  const rank = (id: string) => {
    const i = order.indexOf(id)
    return i < 0 ? order.length : i
  }
  return [...rules].sort(([a], [b]) => rank(a) - rank(b))
}

/** The package a bare import names: `@scope/name` or `name`. */
const packageOf = (target: string) =>
  target
    .split('/')
    .slice(0, target.startsWith('@') ? 2 : 1)
    .join('/')

/** The findings a line to remove stands for: its files and rules, toward its own end (a folder or a library). */
export function lineFindings(model: MapModel, edges: readonly ModelEdge[]): MapFinding[] {
  const out = new Set<MapFinding>()
  for (const edge of edges) {
    const to = model.nodes[edge.to]
    const files = new Set(edge.files ?? [])
    const rules = new Set(edge.rules ?? [])
    for (const f of model.graph.findings ?? []) {
      if (!files.has(f.file) || !rules.has(f.rule)) continue
      const toward =
        to.type === 'library'
          ? to.id === `library:${packageOf(f.target)}`
          : !to.path || f.target.startsWith(to.path) || f.detail !== 'import'
      if (toward) out.add(f)
    }
  }
  return [...out]
}

/** What is in focus for a pick: a picked line (`l:<key>`) through the end it runs from, which lights it. */
export const focusIdOf = (picked: string | null) =>
  picked?.startsWith('l:') ? picked.slice(2).split('|')[0] : picked

/**
 * The two layers' badges: each node counts the violations and ports of what it stands for, a node standing for
 * several parts (a folded group, a part with parts folded inside it) all of theirs; a group and an area count theirs.
 */
export function badgeLayers(nodes: ViewNode[], input: ViewInput) {
  const l = input.layers
  if (!l) return
  const countsOf = (n: ViewNode) => {
    if (!l.findingsFor || !l.portsFor || !n.covers || n.covers.length === 1)
      return l.countsOf(n.part >= 0 ? partId(n.part) : n.id)
    return measure(
      n.covers.flatMap((p) => l.findingsFor?.(partId(p)) ?? []),
      n.covers.flatMap((p) => l.portsFor?.(partId(p)) ?? []),
    )
  }
  for (const n of nodes) {
    if (n.level === 'root' || n.type === 'port') continue
    const c = countsOf(n)
    if (input.layersOn.has('to-remove') && c.violations > 0) n.removes = c.violations
    if (input.layersOn.has('to-build') && c.ports > 0 && n.level !== 'part') n.builds = c.ports
  }
}
