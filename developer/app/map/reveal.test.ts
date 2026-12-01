import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import { aroundSelection, forcedParts, revealable, revealKind } from './reveal'

const model = buildModel(FIXTURE_GRAPH)
const at = (id: string) => indexIn(model, id)

describe('reveal', () => {
  it('tells endpoints and tables from the other parts', () => {
    expect(revealKind('endpoint')).toBe('endpoints')
    expect(revealKind('collection')).toBe('tables')
    expect(revealKind('global')).toBe('tables')
    expect(revealKind('screen')).toBeNull()
  })

  it('draws a table only when its switch is on, and a quiet one not when only busy ones are asked for', () => {
    const table = at('collection:events')
    expect(revealable(model, table, { endpoints: 'off', tables: 'off' })).toBe(false)
    expect(revealable(model, table, { endpoints: 'off', tables: 'all' })).toBe(true)
    expect(revealable(model, table, { endpoints: 'off', tables: 'busy' })).toBe(false)
    expect(revealable(model, at('screen:/events'), { endpoints: 'off', tables: 'off' })).toBe(true)
  })

  it('fans out the tables around the selected part when their switch is on', () => {
    const around = aroundSelection(model, at('screen:/events'), { endpoints: 'off', tables: 'all' })
    expect([...around]).toEqual([at('collection:events')])
    expect(aroundSelection(model, -1, { endpoints: 'all', tables: 'all' }).size).toBe(0)
  })
})

describe('forcedParts', () => {
  const model = buildModel(FIXTURE_GRAPH)
  const at = (id: string) => indexIn(model, id)
  const off = { endpoints: 'off', tables: 'off' } as const

  it('keeps every stop of a traced route drawn while the route stands, whatever the switches', () => {
    // posts → events → /events: two tables and a page, with the table switch off
    const route = {
      nodes: [at('collection:posts'), at('collection:events'), at('screen:/events')],
      edges: [],
    }
    const forced = forcedParts(model, at('screen:/events'), off, route)
    for (const stop of route.nodes) expect(forced.has(stop)).toBe(true)
  })

  it('draws the selection and what it reveals, and nothing more once the route is cleared', () => {
    const forced = forcedParts(model, at('screen:/events'), off, null)
    expect([...forced]).toEqual([at('screen:/events')])
    expect(forcedParts(model, -1, off, null).size).toBe(0)
  })
})
