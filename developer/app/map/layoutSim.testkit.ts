import { forceCenter, forceLink, forceManyBody, forceSimulation } from 'd3-force-3d'

import { configureForces, type ForceHost } from './forces'
import { GLIDE_TICKS } from './orbits'
import type { Level, ViewLink, ViewNode } from './view'

/** A drill-down like the real one opened all the way to the areas: four domains, one with most of the areas. */
export function graph() {
  const n = (id: string, level: Level, module = '', cluster = '', radius = 8): ViewNode => ({
    id,
    level,
    part: -1,
    cluster,
    module,
    group: id,
    label: id,
    kind: 'area',
    tone: 0,
    size: 9,
    collapsed: true,
    radius,
  })
  const nodes: ViewNode[] = [n('root', 'root', '', '', 18)]
  const links: ViewLink[] = []
  const sizes: Record<string, number> = { site: 10, platform: 13, work: 1, tools: 2 }
  for (const [d, count] of Object.entries(sizes)) {
    nodes.push({ ...n(`m:${d}`, 'module', d, '', 13), size: count, collapsed: false })
    links.push({
      key: `root|m:${d}`,
      source: 'root',
      target: `m:${d}`,
      layer: 'structure',
      count: 1,
      tree: true,
    })
    for (let i = 0; i < count; i++) {
      nodes.push({
        ...n(`c:${d}${i}`, 'cluster', d, `${d}${i}`, 6 + (i % 5) * 4),
        // a name as long as a real area's, so the names the tests lay out take real room
        label: `Area ${d} ${i}`,
      })
      links.push({
        key: `m|${d}${i}`,
        source: `m:${d}`,
        target: `c:${d}${i}`,
        layer: 'structure',
        count: 1,
        tree: true,
      })
    }
  }
  // relationships between areas of different domains, as heavy as the real map's (nearly a thousand between the
  // site's modules and the platform), which pull them toward each other
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 13; j++)
      links.push({
        key: `x${i}|${j}`,
        source: `c:site${i}`,
        target: `c:platform${j}`,
        layer: 'code',
        count: 8,
      })
  // and within a domain, which pull its areas together
  for (let i = 1; i < 13; i++)
    links.push({
      key: `w${i}`,
      source: `c:platform0`,
      target: `c:platform${i}`,
      layer: 'code',
      count: 20,
    })
  return { nodes, links }
}

/** Runs the layout's forces over `made` for `ticks` steps, from the positions the nodes have now. */
function run(layout: 'organic' | 'mind', made: ReturnType<typeof graph>, ticks: number, glide = 0) {
  const { nodes, links } = made
  const sim = forceSimulation(nodes, 2).velocityDecay(0.32).stop()
  sim.force('charge', forceManyBody())
  // what the graph library sets up itself, which the map's forces must undo where it disturbs them
  sim.force('center', forceCenter())
  sim.force(
    'link',
    (forceLink(links) as { id: (fn: (n: ViewNode) => string) => unknown }).id((d) => d.id),
  )
  const host: ForceHost = {
    d3Force: (name, ...force) => {
      if (force.length > 0) {
        sim.force(name, force[0] ?? null)
        return undefined
      }
      return (sim as unknown as { force(name: string): unknown }).force(name)
    },
  }
  configureForces(host, 2, 1, layout, { glide })
  sim.tick(ticks)
  const r = (node: ViewNode) => Math.hypot(node.x ?? 0, node.y ?? 0)
  return { nodes, r }
}

export function settle(layout: 'organic' | 'mind', made = graph()) {
  made.nodes.forEach((node, i) => Object.assign(node, { x: Math.cos(i) * 50, y: Math.sin(i) * 50 }))
  return run(layout, made, 300)
}

/** The layout switched to `layout` with the nodes where they are: `ticks` steps of the glide to the new places. */
export function settleFrom(layout: 'organic' | 'mind', made = graph(), ticks = 300) {
  return run(layout, made, ticks, GLIDE_TICKS)
}
