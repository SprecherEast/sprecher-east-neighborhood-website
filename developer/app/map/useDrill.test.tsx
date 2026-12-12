// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH } from './fixture'
import { buildModel } from './model'
import { useDrill } from './useDrill'
import { buildView } from './view'

const model = buildModel(FIXTURE_GRAPH)
const clusters = buildClusters(model)
const tree = buildHierarchy(model, clusters)

describe('useDrill at the opening', () => {
  it('opens with the centre and every domain open but one folded onto its one area, and every area closed', () => {
    const { result } = renderHook(() => useDrill(clusters, tree))
    expect(result.current.rootOpen).toBe(true)
    expect([...result.current.modulesOpen].sort()).toEqual(['business', 'governance'])
    expect(result.current.open.size).toBe(0)
    expect(result.current.hidden.size).toBe(0)
  })

  it('draws the domains and their areas at once, the areas closed', () => {
    const { result } = renderHook(() => useDrill(clusters, tree))
    const d = result.current
    const view = buildView(model, clusters, tree, {
      rootOpen: d.rootOpen,
      modulesOpen: d.modulesOpen,
      open: d.open,
      hidden: d.hidden,
      layersOn: new Set(['structure', 'data', 'code']),
      reveal: d.reveal,
    })
    expect(view.nodes.some((n) => n.level === 'module')).toBe(true)
    const areas = view.nodes.filter((n) => n.level === 'cluster')
    expect(areas.length).toBeGreaterThan(0)
    expect(areas.every((a) => a.collapsed)).toBe(true)
    expect(view.nodes.some((n) => n.level === 'part')).toBe(false)
  })

  it('still closes a domain with a click and Collapse back to the domains alone', () => {
    const { result } = renderHook(() => useDrill(clusters, tree))
    act(() => result.current.collapseAll())
    expect(result.current.modulesOpen.size).toBe(0)
    expect(result.current.rootOpen).toBe(true)
  })
})
