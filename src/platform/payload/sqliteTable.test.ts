import type { Payload } from 'payload'
import { describe, expect, it } from 'vitest'

import { sqliteTable } from './sqliteTable'

/** A Payload whose database adapter holds one table, `reviews`, and its Drizzle. */
function payloadWith(tables: Record<string, object>) {
  const drizzle = { update: () => undefined }
  return { payload: { db: { tables, drizzle } } as unknown as Payload, drizzle }
}

describe('sqliteTable', () => {
  it('gives the adapter’s Drizzle and the table named', () => {
    const table = { name: 'reviews' }
    const { payload, drizzle } = payloadWith({ reviews: table })

    const found = sqliteTable(payload, 'reviews')

    expect(found.db).toBe(drizzle)
    expect(found.table).toBe(table)
  })

  it('throws for a table the database does not have, naming it', () => {
    const { payload } = payloadWith({ reviews: {} })

    expect(() => sqliteTable(payload, 'missing')).toThrow('The table missing is missing')
  })
})
