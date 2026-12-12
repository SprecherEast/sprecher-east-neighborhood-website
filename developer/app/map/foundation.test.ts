import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { areaTree, listedBy } from './disclosure'
import { buildHierarchy, domainsToAreas } from './domains'
import { indexIn } from './fixture'
import { LIBRARY_GRAPH } from './fixtureLibraries'
import {
  FOUNDATION_ID,
  FOUNDATION_LABEL,
  FOUNDATION_SHARE,
  foundationOf,
  libraryCategoriesOf,
} from './foundation'
import { categoryGroup, foundationContents } from './foundationContents'
import { buildModel } from './model'
import { REVEAL_NONE } from './reveal'
import { buildView, endId, moduleId, type ViewInput } from './view'

const model = buildModel(LIBRARY_GRAPH)
const clusters = buildClusters(model)
const tree = buildHierarchy(model, clusters)
const at = (id: string) => indexIn(model, id)
const libraries = 'group:libraries'
// External systems and libraries holds one area, so it opens straight to that area's parts
const external = tree.domains.find((d) => d.clusters.includes(libraries))?.key ?? ''
const input: ViewInput = {
  rootOpen: true,
  modulesOpen: new Set([...domainsToAreas(tree), external]),
  open: new Set<string>(),
  hidden: new Set<string>(),
  layersOn: new Set(['structure', 'code', 'libraries']),
  reveal: REVEAL_NONE,
}
const view = (more: Partial<ViewInput> = {}) =>
  buildView(model, clusters, tree, { ...input, ...more })

describe('the foundation: libraries used by more than half of the areas that use any library', () => {
  it('holds the libraries over the share, read from who uses them, never a list kept by hand', () => {
    const f = foundationOf(model)
    expect(FOUNDATION_SHARE).toBe(0.5)
    expect(f.areaCount).toBe(3)
    expect(f.members.map((p) => model.nodes[p].name).sort()).toEqual(['next', 'react'])
    expect(f.has(at('library:zod'))).toBe(false)
  })

  it('never holds a library the rules keep in the adapter layers, however widely it is used', () => {
    // payload is used by all three areas, as react is; its family is Payload, allowed only in the adapters
    const f = foundationOf(model)
    expect(f.areasOf(at('library:payload'))).toHaveLength(3)
    expect(f.has(at('library:payload'))).toBe(false)
    expect(f.areasOf(at('library:react'))).toEqual(['module:events', 'module:news', 'site:s'])
  })

  it('takes its libraries out of their categories, and draws no category left with none', () => {
    const listed = listedBy(model)
    expect(listed.get(at('group:libraries/framework'))).toEqual([at('library:react-dom')])
    expect(listed.get(at('group:libraries/fullstack'))).toBeUndefined()
    const parts = areaTree(model, clusters, tree, libraries, REVEAL_NONE).parts
    expect(parts).not.toContain(at('group:libraries/fullstack'))
    expect(parts).toContain(at('group:libraries/validation'))
  })

  it('is one node, first among the library categories, closed and counting its libraries', () => {
    const v = view()
    const under = v.links
      .filter((l) => l.tree && endId(l.source) === moduleId(external))
      .map((l) => endId(l.target))
    expect(under[0]).toBe(FOUNDATION_ID)
    const node = v.nodes.find((n) => n.id === FOUNDATION_ID)
    expect(node).toMatchObject({ label: FOUNDATION_LABEL, collapsed: true, size: 2 })
    expect(node?.covers?.sort()).toEqual([at('library:next'), at('library:react')].sort())
  })

  it('draws no allowed line to a foundation library, but keeps the lines to any other library', () => {
    const v = view()
    const ends = v.links.filter((l) => !l.tree).flatMap((l) => [endId(l.source), endId(l.target)])
    expect(ends).not.toContain(FOUNDATION_ID)
    // zod is used by Events' collection: its category's line stays
    expect(ends).toContain(`p${at('group:libraries/validation')}`)
    // with the libraries' group closed, no line runs to it for the foundation's libraries either
    const closed = view({ modulesOpen: new Set<string>() })
    const counts = closed.links
      .filter((l) => !l.tree && l.layer === 'libraries')
      .reduce((sum, l) => sum + l.count, 0)
    // zod's and react-dom's, and payload's three: never in the foundation, so its lines show
    expect(counts).toBe(5)
  })

  it('lists, for a group, the library categories its parts use, with the foundation as one of them', () => {
    const business = tree.domains.find((d) => d.clusters.includes('module:events'))?.key ?? ''
    expect(libraryCategoriesOf(model, clusters, tree, business)).toEqual([
      { id: FOUNDATION_ID, part: -1, name: FOUNDATION_LABEL, parts: 2 },
      {
        id: `p${at('group:libraries/cms')}`,
        part: at('group:libraries/cms'),
        name: 'CMS',
        parts: 2,
      },
      {
        id: `p${at('group:libraries/framework')}`,
        part: at('group:libraries/framework'),
        name: 'UI Framework',
        parts: 1,
      },
      {
        id: `p${at('group:libraries/validation')}`,
        part: at('group:libraries/validation'),
        name: 'Validation',
        parts: 1,
      },
    ])
  })
})

describe('the foundation’s details and a group’s library categories', () => {
  it('lists the foundation’s libraries with how many areas use each, then the areas that use them', () => {
    const [libs, users] = foundationContents(model, clusters, tree)
    expect(libs.title).toBe('Libraries')
    expect(libs.items.map((i) => [i.name, i.side])).toEqual([
      ['next', '^1.0.0 · 2 areas'],
      ['react', '^1.0.0 · 3 areas'],
    ])
    expect(libs.file).toBe('package.json')
    expect(users.title).toBe('Used by')
    expect(users.items.map((i) => [i.name, i.side])).toEqual([
      ['Events', '1 part'],
      ['News', '1 part'],
      ['Site-wide', '1 part'],
    ])
  })

  it('lists a group’s categories as rows, the foundation first, each picking its category', () => {
    const business = tree.domains.find((d) => d.clusters.includes('module:events'))?.key ?? ''
    const group = categoryGroup(model, libraryCategoriesOf(model, clusters, tree, business))
    expect(group.title).toBe('Library categories')
    expect(group.items[0].node).toBe(FOUNDATION_ID)
    expect(group.items.map((i) => [i.part, i.name, i.side])).toEqual([
      [-1, FOUNDATION_LABEL, '2 parts'],
      [at('group:libraries/cms'), 'CMS', '2 parts'],
      [at('group:libraries/framework'), 'UI Framework', '1 part'],
      [at('group:libraries/validation'), 'Validation', '1 part'],
    ])
  })
})
