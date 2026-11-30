import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import { aroundSelection, revealable, revealKind } from './reveal'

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
