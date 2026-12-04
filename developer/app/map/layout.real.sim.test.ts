import fs from 'node:fs'

import { forceLink, forceSimulation } from 'd3-force-3d'
import { describe, expect, it } from 'vitest'

import { carryPositions } from './carry'
import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { configureForces, type ForceHost } from './forces'
import { PHYSICS, REST_TICKS } from './graphTypes'
import { defaultLayers } from './mapState'
import { buildModel } from './model'
import { readGraphFile } from './readGraphFile'
import { REVEAL_NONE } from './reveal'
import { anchorOf, OPENING_TICKS } from './spec'
import { buildView, type View } from './view'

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
      modulesOpen: new Set(tree.domains.map((d) => d.key)),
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

const degrees = (rad: number) => (rad * 180) / Math.PI
const apart = (a: number, b: number) =>
  Math.abs(degrees(Math.atan2(Math.sin(a - b), Math.cos(a - b))))

describe('the real map, settled as it opens (default layers)', () => {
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
  const centre = nodes.find((n) => n.level === 'root')
  const domains = nodes.filter((n) => n.level === 'module')
  const angle = (n: { x?: number; y?: number }) =>
    Math.atan2((n.y ?? 0) - (centre?.y ?? 0), (n.x ?? 0) - (centre?.x ?? 0))

  it('puts each domain within 25 degrees of its anchor angle, seen from the centre', () => {
    domains.forEach((d, i) =>
      expect(apart(angle(d), anchorOf(i, domains.length).angle), d.label).toBeLessThan(25),
    )
  })

  it('spreads the domains round the centre, no two closer than 40 degrees', () => {
    for (let i = 0; i < domains.length; i++)
      for (let j = i + 1; j < domains.length; j++)
        expect(
          apart(angle(domains[i]), angle(domains[j])),
          `${domains[i].label} ${domains[j].label}`,
        ).toBeGreaterThan(40)
  })
})
