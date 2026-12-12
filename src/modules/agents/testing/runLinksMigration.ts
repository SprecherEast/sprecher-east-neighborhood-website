import type { Payload } from 'payload'

import { RUN_LINKS_MIGRATION } from '../cms/runRetention'

/**
 * Records the run reports migration as having run at `at`, as `payload migrate` does in
 * production, for the tests of the run log's retention (#1698): a database built from the config
 * has no migration rows, and without this one the cleanup deletes nothing. Answers the row's id.
 */
export async function recordRunLinksMigration(payload: Payload, at: string): Promise<number> {
  const row = await payload.create({
    collection: 'payload-migrations',
    data: { name: RUN_LINKS_MIGRATION, batch: 1 },
    overrideAccess: true,
  })
  await payload.db.updateOne({
    collection: 'payload-migrations',
    id: row.id,
    data: { createdAt: at },
  })
  return row.id
}
