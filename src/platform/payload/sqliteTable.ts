import type { SQLiteAdapter } from '@payloadcms/db-sqlite'
import type { Payload } from 'payload'

/**
 * A table of the site's SQLite database and the database to write it with, for the few statements
 * Payload's own API can't make atomic: its `update` finds rows and then writes them one by one, so
 * a write that must land only on a row still in some state (spend a code once, claim a review once)
 * is one conditional `UPDATE` here instead. `name` is the table's name in the database.
 */
export function sqliteTable(payload: Payload, name: string) {
  const adapter = payload.db as unknown as SQLiteAdapter
  const table = adapter.tables[name]
  if (!table) throw new Error(`The table ${name} is missing`)
  return { db: adapter.drizzle, table }
}
