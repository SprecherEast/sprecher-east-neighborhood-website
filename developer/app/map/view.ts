import type { Clusters } from './clusters'
import { isListed } from './disclosure'
import { partsOf, type Domain, type Hierarchy } from './domains'
import { measure, type LayerCounts } from './layers'
import type { MapModel } from './model'
import { placeOpenArea, portNode } from './openArea'
import type { Reveal } from './reveal'
import type { MapFinding, MapTarget } from './types'
import { viewLinks } from './viewLinks'
import { CLUSTER_RADIUS, MODULE_RADIUS, node, partNode, ROOT_RADIUS } from './viewNode'

/** How deep in the drill-down a node is: the root, a domain, an area, or one part. */
export type Level = 'root' | 'module' | 'cluster' | 'part'

/** A node the graph library draws: the root, a domain, an area, or one part of an open area. */
export type ViewNode = {
  id: string
  level: Level
  /** The part's position in `model.nodes`; -1 for the root, a domain or an area */
  part: number
  /** The area it belongs to ('' for the root and a domain) */
  cluster: string
  /** The domain it belongs to ('' for the root) */
  module: string
  /** The branch of its area's tree a part sits on (`Clusters.groupOf`); the node's own key otherwise */
  group: string
  label: string
  kind: string
  /** The scanner's type of a part ('' for the root, a domain and an area), which gives its shape (`nodeSpec.ts`) */
  type?: string
  /** A part that heads its group in an open area (the branch the others hang from), so the group is named after it */
  hub?: boolean
  /** The node a part hangs from where that is not its area: its domain, for an area the map folds away (`Hierarchy.folded`, `lifted`) */
  parent?: string
  /** The colour it is drawn in: its domain's, by `tone` */
  tone: number
  /** What a collapsed node holds (parts of an area, areas of a domain, domains of the root); 1 for a part */
  size: number
  /** A collapsed node, drawn with a dashed ring and a count badge */
  collapsed: boolean
  /** A workflow step: its number, and whether it needs the reader's input (drawn in its node, `nodeSpec.ts`) */
  step?: { number: number; needsInput: boolean }
  /** A part with watch-outs written about it */
  warns?: boolean
  /** MOCKUP (#1708): an area's or a domain's rule breaks to remove, drawn as a badge while To remove is on */
  removes?: number
  /** MOCKUP (#1708): an area's or a domain's ports to build, drawn as a badge while To build is on */
  builds?: number
  /** MOCKUP (#1708): a port not built yet (its rim dashed) */
  planned?: boolean
  /** MOCKUP (#1708): a part that opens one level onto the map (a layer or folder whose parts are folded inside it) */
  opens?: boolean
  /** MOCKUP (#1708): the parts a part-level node stands for: itself and what is folded inside it, for its counts */
  covers?: number[]
  /** MOCKUP (#1708): opened only on the way to the selection, to be kept open (`useDrill.keep`) */
  opensFor?: boolean
  /** MOCKUP (#1708): a folded group's own parts, listed in its details */
  members?: number[]
  radius: number
  // positions and pins, which the graph library reads and writes
  x?: number
  y?: number
  z?: number
  fx?: number
  fy?: number
  fz?: number
}

/** A line the graph library draws, from the part that depends to the part it depends on. */
export type ViewLink = {
  key: string
  source: string | ViewNode
  target: string | ViewNode
  layer: string
  /** How many relationships the line stands for */
  count: number
  /** A line of the drill-down itself (root to domain, domain to area, area to part) */
  tree?: boolean
  /** The relationship runs both ways between the two ends: the line is one, with an arrowhead each way */
  twoWay?: boolean
  /** MOCKUP (#1708): a line to build's kind (uses, implements, binds), which gives its head */
  kind?: string
  /** MOCKUP (#1708): the relationships (positions in `model.edges`) a layer line stands for, for its details */
  edges?: number[]
}

export type View = {
  nodes: ViewNode[]
  links: ViewLink[]
  /** MOCKUP (#1708): the node each part not drawn on its own stands in (a folded group, or the part it is inside) */
  stands?: ReadonlyMap<number, string>
}

export type ViewInput = {
  /** The root shows its domains */
  rootOpen: boolean
  /** Domains that show their areas */
  modulesOpen: ReadonlySet<string>
  /** Areas shown part by part */
  open: ReadonlySet<string>
  /** Areas switched off */
  hidden: ReadonlySet<string>
  /** Relationship layers switched on */
  layersOn: ReadonlySet<string>
  /** Whether endpoints and tables are drawn as parts (`reveal.ts`) */
  reveal: Reveal
  /** Parts drawn even though their area is closed: the selected part, and the endpoints and tables around it */
  extra?: ReadonlySet<number>
  /** MOCKUP (#1708): the parts opened one level (a layer or folder whose parts are folded inside it) */
  partsOpen?: ReadonlySet<number>
  /** MOCKUP (#1708): the folded groups opened one level (by their node's id) */
  foldsOpen?: ReadonlySet<string>
  /** MOCKUP (#1708): the two layers' counts of a node, and the lines not in the total (drawn on their own layer) */
  layers?: {
    countsOf: (id: string) => Pick<LayerCounts, 'breaks' | 'ports'>
    findingsFor?: (id: string) => MapFinding[]
    portsFor?: (id: string) => MapTarget[]
    apartEdge: (edge: { to: number; files?: string[] }) => boolean
  }
}

export const ROOT_ID = 'root'
export const partId = (part: number) => `p${part}`
export const clusterId = (key: string) => `c:${key}`
export const moduleId = (key: string) => `m:${key}`

/** The root or domain a part of the graph is drawn as (the site's node, a group's node), or undefined for any other. */
export function hubIdOf(tree: Hierarchy, part: number): string | undefined {
  if (part === tree.rootPart) return ROOT_ID
  const domain = tree.groupPart.get(part)
  return domain === undefined ? undefined : moduleId(domain)
}

/**
 * The node that stands for a part on the map: its hub for the site or a group, the area itself for an area's own
 * part (its domain for an area folded into it, its one part for an area drawn as that part), else the part.
 */
export function viewIdOf(clusters: Clusters, tree: Hierarchy, part: number): string {
  const hub = hubIdOf(tree, part)
  if (hub) return hub
  const key = clusters.clusterOf[part]
  if (tree.areaPart.get(key) !== part) return partId(part)
  if (tree.folded.has(key)) return moduleId(tree.domainOf.get(key) ?? '')
  const lone = tree.lifted.get(key)
  return lone === undefined ? clusterId(key) : partId(lone)
}

/** The end id of a link, before or after the graph library swaps ids for the node objects. */
export const endId = (end: string | ViewNode) => (typeof end === 'string' ? end : end.id)

/**
 * What the map shows, as a drill-down: the root alone, or with its domains; each open domain with its areas; each
 * open area with its parts (endpoints and tables only when their switch is on). Every open node stays drawn as
 * the hub of what it opened, joined to it by a line of the tree. A relationship is carried to the nearest node
 * drawn on each side, and those between the same two nodes on one layer become one line whose `count` adds
 * them up (`viewLinks.ts`).
 */
export function buildView(
  model: MapModel,
  clusters: Clusters,
  tree: Hierarchy,
  input: ViewInput,
): View {
  const nodes: ViewNode[] = []
  const links: ViewLink[] = []
  const join = (from: string, to: string) =>
    links.push({
      key: `${from}|${to}|tree`,
      source: from,
      target: to,
      layer: 'structure',
      count: 1,
      tree: true,
    })
  // what an area draws (MOCKUP #1708: its sections and libraries are listed, not counted)
  const shownCount = (key: string) =>
    partsOf(clusters, tree, key).filter((p) => !isListed(model, p)).length
  const shownDomains = tree.domains.filter((d) => d.clusters.some((k) => !input.hidden.has(k)))
  nodes.push(
    node(
      ROOT_ID,
      'root',
      -1,
      '',
      '',
      tree.rootLabel,
      'area',
      0,
      shownDomains.length,
      !input.rootOpen,
      ROOT_RADIUS,
    ),
  )
  if (!input.rootOpen) return { nodes, links }
  const extra = input.extra ?? new Set<number>()
  /** Draws an area's parts under `parent`: open, one level of its tree (MOCKUP #1708, `openArea.ts`); else the extras. */
  const addParts = (key: string, parent: string, domain: Domain, expanded: boolean) => {
    const cluster = clusters.byKey.get(key)
    if (!cluster) return
    const placed = new Set<number>()
    const hang = (n: ViewNode, under: string) => {
      if (under !== clusterId(key)) n.parent = under
      nodes.push(n)
      join(under, n.id)
    }
    if (expanded)
      for (const part of placeOpenArea(
        model,
        clusters,
        tree,
        { key, label: cluster.label, domain, parent },
        input,
        hang,
      ))
        placed.add(part)
    // the selected part and the tables and endpoints around it are drawn whatever their area and switches; a note's
    // sections and a category's libraries never are: their document or category stands for them
    for (const part of partsOf(clusters, tree, key)) {
      if (!extra.has(part) || placed.has(part) || isListed(model, part)) continue
      const p = partNode(model, clusters, part, key, cluster.label, domain)
      p.covers = [part]
      hang(p, parent)
    }
    // MOCKUP (#1708): an open area shows its ports while To build is on
    if (!expanded || !input.layersOn.has('to-build')) return
    for (const part of clusters.ports.get(key) ?? [])
      hang(portNode(model, clusters, part, key, cluster.label, domain), parent)
  }
  for (const domain of shownDomains) {
    const mid = moduleId(domain.key)
    const areas = domain.clusters.filter((k) => !input.hidden.has(k))
    const open = input.modulesOpen.has(domain.key)
    // a domain with one area shows that area's parts itself, and counts them
    const only = areas.length === 1 && tree.folded.has(areas[0]) ? areas[0] : undefined
    nodes.push(
      node(
        mid,
        'module',
        -1,
        '',
        domain.key,
        domain.label,
        'area',
        domain.tone,
        only === undefined ? areas.length : shownCount(only),
        !open,
        MODULE_RADIUS,
      ),
    )
    join(ROOT_ID, mid)
    // a closed domain still draws the areas that hold a part drawn whatever its switches (the selection, what it
    // reveals, a traced route), as the way to that part
    const drawnAreas = open
      ? areas
      : areas.filter((k) => clusters.byKey.get(k)?.members.some((part) => extra.has(part)))
    for (const key of drawnAreas) {
      const cluster = clusters.byKey.get(key)
      if (!cluster) continue
      if (tree.folded.has(key)) {
        addParts(key, mid, domain, open)
        continue
      }
      // an area of one part is that part, drawn in its place
      const lone = tree.lifted.get(key)
      if (lone !== undefined) {
        nodes.push({ ...partNode(model, clusters, lone, key, cluster.label, domain), parent: mid })
        join(mid, partId(lone))
        continue
      }
      const cid = clusterId(key)
      const expanded = input.open.has(key)
      nodes.push(
        node(
          cid,
          'cluster',
          -1,
          key,
          domain.key,
          cluster.label,
          'area',
          domain.tone,
          shownCount(key),
          !expanded,
          CLUSTER_RADIUS,
        ),
      )
      join(mid, cid)
      addParts(key, cid, domain, expanded)
    }
  }
  const counts = input.layers?.countsOf
  const stands = new Map<number, string>()
  for (const n of nodes)
    for (const part of n.covers ?? []) if (!stands.has(part)) stands.set(part, n.id)
  // a part-level node counts the breaks of every part it stands for (MOCKUP #1708: what is folded inside it too)
  const countsOfNode = (n: ViewNode) => {
    const l = input.layers
    if (!l?.findingsFor || !l.portsFor || !n.covers || n.covers.length === 1)
      return counts?.(n.part >= 0 ? partId(n.part) : n.id)
    return measure(
      n.covers.flatMap((p) => l.findingsFor?.(partId(p)) ?? []),
      n.covers.flatMap((p) => l.portsFor?.(partId(p)) ?? []),
    )
  }
  if (counts)
    for (const n of nodes) {
      // an area's own node is the area; a part counts the breaks in its file or folder
      if (n.level === 'root' || n.type === 'port') continue
      const c = countsOfNode(n)
      if (c && input.layersOn.has('to-remove') && c.breaks > 0) n.removes = c.breaks
      if (c && input.layersOn.has('to-build') && c.ports > 0 && n.level !== 'part')
        n.builds = c.ports
    }
  const drawn = new Set(nodes.map((n) => n.id))
  return {
    nodes,
    links: [...links, ...viewLinks(model, clusters, tree, input, drawn, stands)],
    stands,
  }
}
