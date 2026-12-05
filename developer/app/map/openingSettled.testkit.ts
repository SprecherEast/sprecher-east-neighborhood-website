import fs from 'node:fs'

import { forceLink, forceSimulation } from 'd3-force-3d'
import { carryPositions } from './carry'
import { buildClusters } from './clusters'
import { buildHierarchy, domainsToAreas } from './domains'
import { configureForces, type ForceHost } from './forces'
import { PHYSICS, REST_TICKS } from './graphTypes'
import { defaultLayers } from './mapState'
import { buildModel } from './model'
import { readGraphFile } from './readGraphFile'
import { REVEAL_NONE } from './reveal'
import { OPENING_TICKS } from './spec'
import { buildView, type View, type ViewNode } from './view'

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
    fs.writeFileSync(FIXTURE, JSON.stringify({ nodes, links }, null, 1) + '\n')
  }
  return JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as View
}

/** The real map's opening view, with its layout settled as it settles on the page, the same every run. */
export function settledOpening(): View & { nodes: ViewNode[] } {
  const { nodes, links } = openingView()
  // a fixed sequence of dice, so the same layout settles every run
  let seed = 999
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
  configureForces(host, 'organic')
  ;(sim as unknown as { alphaMin(v: number): void }).alphaMin(PHYSICS.alphaMin)
  sim.tick(OPENING_TICKS + REST_TICKS)
  return { nodes, links }
}
