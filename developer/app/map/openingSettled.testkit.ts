import fs from 'node:fs'

import { forceLink, forceSimulation } from 'd3-force-3d'
import { carryPositions } from './carry'
import { buildClusters } from './clusters'
import { areaDetails, domainDetails } from './detailsHubs'
import { buildHierarchy, domainsToAreas } from './domains'
import { configureForces, type ForceHost } from './forces'
import { PHYSICS, REST_TICKS } from './graphTypes'
import { defaultLayers } from './mapState'
import { buildModel } from './model'
import { readGraphFile } from './readGraphFile'
import { REVEAL_NONE, type Reveal } from './reveal'
import { OPENING_TICKS } from './spec'
import { buildView, endId, type View, type ViewNode } from './view'

const FIXTURE = 'developer/app/map/openingView.fixture.json'

/**
 * The opening view of the real map: the centre, every domain and its closed areas, and the lines between them on the
 * default layers. The scanner's graph is generated and large (`npm run knowledge:map`), so what the test needs is
 * kept as a small snapshot. To refresh it after the map's areas or default layers change, run
 * `UPDATE_OPENING_FIXTURE=1 npx vitest run developer/app/map/layout.real.sim.test.ts` with the graph made.
 */
function openingView(): View {
  if (process.env.UPDATE_OPENING_FIXTURE && fs.existsSync('docs/knowledge/graph.json')) {
    const model = buildModel(readGraphFile(process.cwd()))
    const clusters = buildClusters(model)
    const tree = buildHierarchy(model, clusters)
    const view = buildView(model, clusters, tree, {
      rootOpen: true,
      modulesOpen: domainsToAreas(tree),
      open: new Set(),
      hidden: new Set(),
      layersOn: defaultLayers(model),
      reveal: REVEAL_NONE,
    })
    const nodes = view.nodes.map(
      ({
        id,
        level,
        part,
        cluster,
        module,
        group,
        label,
        kind,
        tone,
        size,
        collapsed,
        radius,
        parent,
      }) => ({
        id,
        level,
        part,
        cluster,
        module,
        group,
        label,
        kind,
        tone,
        size,
        collapsed,
        radius,
        ...(parent ? { parent } : {}),
      }),
    )
    const links = view.links.map(({ key, source, target, layer, count, tree: t }) => ({
      key,
      source: typeof source === 'string' ? source : source.id,
      target: typeof target === 'string' ? target : target.id,
      layer,
      count,
      tree: t,
    }))
    const opened = openedChildren(model, clusters, tree)
    const groups = Object.fromEntries(
      tree.domains.map((d) => {
        const details = domainDetails(model, clusters, tree, d.key)
        return [
          d.key,
          {
            parts: drawnTile(details.stats),
            listed: details.parts.items.length,
            links: details.links.map((l) => l.name),
          },
        ]
      }),
    )
    const areas = Object.fromEntries(
      clusters.list
        .filter((c) => tree.domainOf.has(c.key))
        .map((c) => [c.key, drawnTile(areaDetails(model, clusters, tree, c.key).stats)]),
    )
    fs.writeFileSync(
      FIXTURE,
      JSON.stringify({ nodes, links, opened, groups, areas }, null, 1) + '\n',
    )
  }
  return JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as View
}

/** The Size tile that counts what a node draws: its parts, or a library area's categories (`sizeTiles`). */
const drawnTile = (stats: { label: string; value: number }[]) =>
  stats.find((s) => s.label === 'parts' || s.label === 'categories')?.value ?? 0

/** What each container shows when the map is opened all the way: every domain and area, tables and endpoints off and on. */
type Opened = Record<'none' | 'all', Record<string, number>>

/** How many children each drawn container has with the whole map opened (`Opened`), by `<id> <name>`. */
function openedChildren(
  model: ReturnType<typeof buildModel>,
  clusters: ReturnType<typeof buildClusters>,
  tree: ReturnType<typeof buildHierarchy>,
): Opened {
  const count = (reveal: Reveal) => {
    const view = buildView(model, clusters, tree, {
      rootOpen: true,
      modulesOpen: new Set(tree.domains.map((d) => d.key)),
      open: new Set(clusters.list.map((c) => c.key)),
      hidden: new Set(),
      layersOn: defaultLayers(model),
      reveal,
    })
    const label = new Map(view.nodes.map((n) => [n.id, `${n.id} ${n.label}`]))
    const children: Record<string, number> = {}
    for (const link of view.links.filter((l) => l.tree)) {
      const from = label.get(endId(link.source)) ?? endId(link.source)
      children[from] = (children[from] ?? 0) + 1
    }
    return children
  }
  return { none: count(REVEAL_NONE), all: count({ endpoints: 'all', tables: 'all' }) }
}

/** What each group's details say: the parts on its Size tile, the parts it lists, and its link rows' names. */
type GroupFacts = Record<string, { parts: number; listed: number; links: string[] }>

/** The real map's containers opened all the way, and each group's details, from the snapshot (`openedChildren`). */
export function openedContainers(): Opened & {
  groups: GroupFacts
  /** The parts on each area's Size tile, by key */
  areas: Record<string, number>
} {
  openingView()
  const data = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as {
    opened: Opened
    groups: GroupFacts
    areas: Record<string, number>
  }
  return { ...data.opened, groups: data.groups, areas: data.areas }
}

/**
 * The real map's opening view, with its layout settled as it settles on the page. A given `seed` settles the same
 * layout every run, the layout's own nudges included; the page rolls its own dice, so a test of what must hold on
 * every load tries several seeds.
 */
export function settledOpening(start = 999): View & { nodes: ViewNode[] } {
  const { nodes, links } = openingView()
  // a fixed sequence of dice, so the same layout settles every run
  let seed = start
  const dice = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  carryPositions(new Map(), nodes, links, dice)
  const sim = forceSimulation(nodes, 2)
    .velocityDecay(PHYSICS.velocityDecay)
    .alphaDecay(PHYSICS.alphaDecay)
    .stop()
  sim.force(
    'link',
    (forceLink(links) as { id: (fn: (d: { id: string }) => string) => unknown }).id((d) => d.id),
  )
  const host: ForceHost = {
    d3Force: (name, ...force) => {
      if (force.length > 0) sim.force(name, force[0] ?? null)
      return (sim as unknown as { force(name: string): unknown }).force(name)
    },
  }
  configureForces(host, 'organic', undefined, dice)
  ;(sim as unknown as { alphaMin(v: number): void }).alphaMin(PHYSICS.alphaMin)
  sim.tick(OPENING_TICKS + REST_TICKS)
  return { nodes, links }
}
