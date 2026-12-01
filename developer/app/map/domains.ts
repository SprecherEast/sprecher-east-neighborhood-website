import { OTHER_CLUSTER, type Clusters } from './clusters'
import type { MapModel } from './model'

/** One of the few top domains the areas fall into: the first ring around the map's root. */
export type Domain = {
  key: string
  label: string
  /** What the domain holds, in a sentence, for its details */
  summary: string
  /** Its areas, largest first */
  clusters: string[]
  /** Which of the domains' colours it takes */
  tone: number
}

export type Hierarchy = {
  /** The map's one root: the site's own node */
  rootLabel: string
  rootSummary: string
  domains: Domain[]
  domainOf: Map<string, string>
  /** The part each area is named after (its own node), drawn as the area itself rather than as one of its parts */
  areaPart: Map<string, number>
}

/**
 * The domains, in the order they are drawn, and which areas each takes, by the kind of folder the scanner made
 * the area from (its id's prefix): the site's modules, the platform's shared areas and the application's own
 * features, how the team works, and the libraries and jobs the rest builds on.
 */
const DOMAINS = [
  {
    key: 'site',
    label: 'Site features',
    summary: 'What neighbors use: the pages and modules of the site.',
    takes: ['module', 'site'],
  },
  {
    key: 'platform',
    label: 'Platform',
    summary:
      'The shared pieces every feature builds on: the UI kit, the content system, the theme.',
    takes: ['platform-area', 'feature'],
  },
  {
    key: 'work',
    label: 'Team and AI agents',
    summary: 'The rules, guides, skills and checks the team and its AI agents follow.',
    takes: ['group:how-we-work'],
  },
  {
    key: 'tools',
    label: 'Libraries and jobs',
    summary: 'The open-source libraries, scheduled tasks and other parts the rest relies on.',
    takes: [],
  },
] as const

const LAST = DOMAINS.length - 1

function domainIndex(clusterKey: string): number {
  const prefix = clusterKey.split(':')[0]
  const at = DOMAINS.findIndex((d) =>
    (d.takes as readonly string[]).some((t) => t === clusterKey || t === prefix),
  )
  return clusterKey === OTHER_CLUSTER || at < 0 ? LAST : at
}

/** The root, the domains with their areas, and the part that is each area's own node. */
export function buildHierarchy(model: MapModel, clusters: Clusters): Hierarchy {
  const domainOf = new Map<string, string>()
  const lists: string[][] = DOMAINS.map(() => [])
  for (const cluster of clusters.list) {
    const at = domainIndex(cluster.key)
    lists[at].push(cluster.key)
    domainOf.set(cluster.key, DOMAINS[at].key)
  }
  const domains = DOMAINS.map((d, i) => ({
    key: d.key,
    label: d.label,
    summary: d.summary,
    clusters: lists[i],
    tone: i,
  })).filter((d) => d.clusters.length > 0)
  const areaPart = new Map<string, number>()
  for (const cluster of clusters.list) {
    const own = model.index.get(cluster.key)
    if (own !== undefined) areaPart.set(cluster.key, own)
  }
  const root = model.nodes.find((n) => n.type === 'site')
  return {
    rootLabel: root?.name ?? model.graph.repository.name,
    rootSummary: root?.summary ?? '',
    domains,
    domainOf,
    areaPart,
  }
}
