import type { Clusters } from './clusters'
import { partsOf, type Hierarchy } from './domains'
import { issuesOf, placeOf, sentence, type Item, type Stat } from './details'
import { KINDS, kindOf } from './kinds'
import type { MapModel } from './model'

/** A row that opens a domain or an area (`id`, a view node id) rather than a part. */
export type HubItem = { id: string; name: string; tone: number; side: string }

/** What the details panel shows for the root, a domain or an area; an empty list is a section not shown. */
export type HubDetails = {
  chips: string[]
  title: string
  summary: string
  stats: Stat[]
  /** The domains of the root, the areas of a domain */
  hubs: { title: string; items: HubItem[] }
  /** The most connected parts (root), the parts of an area */
  parts: { title: string; items: Item[] }
  /** Other domains a domain is joined to, with how many relationships */
  links: HubItem[]
  /** What the parts of an area have in common: their kinds, and what its note says to watch */
  common: string[]
  watchOuts: string[]
  issues: number[]
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const degree = (model: MapModel, part: number) =>
  model.incident[part].filter((i) => model.edges[i].type !== 'contains').length

const topParts = (
  model: MapModel,
  clusters: Clusters,
  parts: readonly number[],
  limit: number,
  /** Keep the parts with no links too, for a list of what is drawn rather than of the busiest */
  all = false,
): Item[] =>
  [...parts]
    .map((p) => ({ p, n: degree(model, p) }))
    .filter((x) => all || x.n > 0)
    .sort((a, b) => b.n - a.n || model.nodes[a.p].name.localeCompare(model.nodes[b.p].name))
    .slice(0, limit)
    .map(({ p, n }) => ({
      part: p,
      name: model.nodes[p].name,
      kind: kindOf(model.nodes[p].type).key,
      side: placeOf(clusters, p),
      count: n,
    }))

/** The root: the map's size, its domains and the most connected parts. */
export function rootDetails(model: MapModel, clusters: Clusters, tree: Hierarchy): HubDetails {
  const count = (types: string[]) => model.nodes.filter((n) => types.includes(n.type)).length
  const areas = new Set(tree.areaPart.values())
  const all = model.nodes.map((_, i) => i).filter((i) => !areas.has(i))
  return {
    chips: ['Knowledge map'],
    title: tree.rootLabel,
    summary: sentence(tree.rootSummary),
    stats: [
      { label: 'parts', value: model.nodes.length },
      { label: 'areas', value: clusters.list.length },
      { label: 'links', value: model.edges.filter((e) => e.type !== 'contains').length },
      { label: 'tables', value: count(['collection', 'global']) },
      { label: 'endpoints', value: count(['endpoint']) },
    ],
    hubs: {
      title: 'Domains',
      items: tree.domains.map((d) => ({
        id: `m:${d.key}`,
        name: d.label,
        tone: d.tone,
        // a domain folded onto its one area holds that area's parts
        side: tree.folded.has(d.clusters[0] ?? '')
          ? plural(partsOf(clusters, tree, d.clusters[0]).length, 'part')
          : plural(d.clusters.length, 'area'),
      })),
    },
    parts: { title: 'Most connected parts', items: topParts(model, clusters, all, 10) },
    links: [],
    common: [],
    watchOuts: [],
    issues: [],
  }
}

/**
 * A domain: its summary and size, its areas, and the other domains it is joined to. What the map folds into the
 * domain (`Hierarchy.folded`, `lifted`) is listed as it is drawn: as parts, not as areas.
 */
export function domainDetails(
  model: MapModel,
  clusters: Clusters,
  tree: Hierarchy,
  key: string,
): HubDetails {
  const domain = tree.domains.find((d) => d.key === key)
  const areas = domain?.clusters ?? []
  const drawnAreas = areas.filter((k) => !tree.folded.has(k) && !tree.lifted.has(k))
  const ownParts = areas.flatMap((k) => {
    const lone = tree.lifted.get(k)
    return tree.folded.has(k) ? partsOf(clusters, tree, k) : lone === undefined ? [] : [lone]
  })
  const parts = areas.reduce((sum, k) => sum + (clusters.byKey.get(k)?.members.length ?? 0), 0)
  const joins = new Map<string, number>()
  for (const edge of model.edges) {
    if (edge.type === 'contains') continue
    const a = tree.domainOf.get(clusters.clusterOf[edge.from])
    const b = tree.domainOf.get(clusters.clusterOf[edge.to])
    if (a === b || (a !== key && b !== key)) continue
    const other = (a === key ? b : a) ?? ''
    joins.set(other, (joins.get(other) ?? 0) + edge.count)
  }
  return {
    chips: ['Domain'],
    title: domain?.label ?? key,
    summary: domain?.summary ?? '',
    stats: [
      ...(drawnAreas.length > 0 ? [{ label: 'areas', value: drawnAreas.length }] : []),
      { label: 'parts', value: parts },
    ],
    hubs: {
      title: 'Areas',
      items: drawnAreas.map((k) => ({
        id: `c:${k}`,
        name: clusters.byKey.get(k)?.label ?? k,
        tone: domain?.tone ?? 0,
        side: plural(clusters.byKey.get(k)?.members.length ?? 0, 'part'),
      })),
    },
    parts: {
      title: ownParts.length > 0 ? 'Parts' : '',
      items: topParts(model, clusters, ownParts, 40, true),
    },
    links: [...joins]
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => {
        const d = tree.domains.find((x) => x.key === k)
        return { id: `m:${k}`, name: d?.label ?? k, tone: d?.tone ?? 0, side: plural(n, 'link') }
      }),
    common: [],
    watchOuts: [],
    issues: [],
  }
}

/** An area: its note's summary, its size, its parts by how connected they are, and what they have in common. */
export function areaDetails(
  model: MapModel,
  clusters: Clusters,
  tree: Hierarchy,
  key: string,
): HubDetails {
  const cluster = clusters.byKey.get(key)
  const members = cluster?.members ?? []
  const own = tree.areaPart.get(key)
  const node = own !== undefined ? model.nodes[own] : undefined
  const domain = tree.domains.find((d) => d.key === tree.domainOf.get(key))
  const kinds = KINDS.map((k) => ({
    k,
    n: members.filter((p) => kindOf(model.nodes[p].type).key === k.key).length,
  }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
  const links = members.reduce((sum, p) => sum + degree(model, p), 0)
  return {
    chips: ['Area', domain?.label ?? ''].filter(Boolean),
    title: cluster?.label ?? key,
    summary: sentence(node?.summary ?? ''),
    stats: [
      { label: 'parts', value: members.length },
      { label: 'links', value: links },
      ...(node?.watchOuts.length
        ? [{ label: 'watch-outs', value: node.watchOuts.length, section: 'watch-outs', warn: true }]
        : []),
    ],
    hubs: { title: '', items: [] },
    parts: {
      title: 'Parts',
      items: topParts(
        model,
        clusters,
        members.filter((p) => p !== own),
        40,
      ),
    },
    links: [],
    common: kinds.map(({ k, n }) => `${plural(n, 'part')}: ${k.label.toLowerCase()}`),
    watchOuts: node?.watchOuts ?? [],
    issues: node ? issuesOf(node.facts) : [],
  }
}
