import type { MapEdge, MapGraph, MapNode } from './types'

/** The versions of the scanner's graph the map reads (scripts/knowledge-map/graph.mjs). */
export const READABLE_VERSIONS = [1, 2]

const GROUP_TYPE = 'architecture-group'
const HOW_WE_WORK = 'group:how-we-work'
/** The groups of version 2 that held "how we work" in version 1: the model's Governance and Delivery. */
const WORK_GROUPS = ['governance', 'delivery']

const structure = (from: string, to: string): MapEdge => ({
  from,
  to,
  type: 'contains',
  layer: 'structure',
  count: 1,
  via: [],
})

/**
 * A version 2 graph in the shape the map was built for (version 1), until the map is changed to draw the eight
 * groups: the group nodes are dropped and what they held hangs off the site again, and the areas of the
 * documents (skills, guidelines, decisions and the rest) sit under the one "How we work" heading they had, so the
 * map looks as before, except that a nested area of documents (the guidelines' frontend patterns) is also drawn. A version 1 graph is returned as it is.
 */
export function asVersionOne(graph: MapGraph): MapGraph {
  if (graph.version === 1) return graph
  const site = graph.nodes.find((n) => n.type === 'site')?.id ?? ''
  const groups = new Set(graph.nodes.filter((n) => n.type === GROUP_TYPE).map((n) => n.id))
  // the areas that hold documents: a top-level area of Governance or Delivery, never the schedule's tasks
  const parentOf = new Map(
    graph.edges.filter((e) => e.type === 'contains').map((e) => [e.to, e.from]),
  )
  const roots = new Set(
    graph.nodes
      .filter(
        (n) =>
          n.type === 'group' &&
          WORK_GROUPS.some((key) => parentOf.get(n.id) === `${GROUP_TYPE}:${key}`),
      )
      .map((n) => n.id),
  )
  const reheaded = (node: MapNode): MapNode =>
    (roots.has(node.id) || roots.has(node.module)) && node.type !== 'scheduled-task'
      ? { ...node, module: HOW_WE_WORK }
      : node
  const heading: MapNode = {
    id: HOW_WE_WORK,
    type: 'group',
    name: 'How we work',
    summary:
      'The skills, AI agents, roles, decisions, guidelines and rules that say how a change is made.',
    path: 'AGENTS.md',
    module: '',
    aliases: [],
    fields: [],
    facts: [],
    watchOuts: [],
    links: [],
  }
  const edges = graph.edges
    .filter((e) => !groups.has(e.to))
    .map((e) => {
      if (e.type !== 'contains' || !groups.has(e.from)) return e
      return roots.has(e.to) ? { ...e, from: HOW_WE_WORK } : { ...e, from: site }
    })
  const nodeTypes = Object.fromEntries(
    Object.entries(graph.nodeTypes).filter(([k]) => k !== GROUP_TYPE),
  )
  return {
    ...graph,
    version: 1,
    nodeTypes,
    nodes: [...graph.nodes.filter((n) => !groups.has(n.id)).map(reheaded), heading],
    edges: [...edges, structure(site, HOW_WE_WORK)],
  }
}
