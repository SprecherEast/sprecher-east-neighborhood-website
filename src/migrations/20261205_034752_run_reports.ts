import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

import { CLAUDE_CLIENTS, WITH_CLAUDE_REDIRECT } from './20261202_075615_publish_on_request'

type Db = MigrateUpArgs['db']

/**
 * Run reports in the run log (#1698): the owner's own AI tool reads a scheduled run's report from
 * another session through the connector. The new `runs` scope (read every agent's run log, write
 * nothing) is given once to the switched-on Claude client (redirect on claude.ai or claude.com) and
 * to the live tokens it already holds, as the publish grant before it was (#1659); every other
 * client and every API key stays as it was, and a new client never holds it until an admin ticks
 * it. An admin can untick it at any time and it stops on the next call.
 */
export async function grantRunsToClaude(db: Db): Promise<void> {
  await db.run(sql`INSERT INTO \`oauth_clients_scopes\` (\`order\`, \`parent_id\`, \`value\`)
    SELECT COALESCE((SELECT MAX(s.\`order\`) FROM \`oauth_clients_scopes\` s WHERE s.\`parent_id\` = c.\`id\`), 0) + 1, c.\`id\`, 'runs'
    FROM \`oauth_clients\` c
    WHERE c.\`id\` IN (${CLAUDE_CLIENTS})
      AND NOT EXISTS (SELECT 1 FROM \`oauth_clients_scopes\` s WHERE s.\`parent_id\` = c.\`id\` AND s.\`value\` = 'runs');`)
  await db.run(sql`UPDATE \`oauth_tokens\`
    SET \`scope\` = TRIM(COALESCE(\`scope\`, '') || ' runs')
    WHERE \`client_id\` IN (${CLAUDE_CLIENTS})
      AND \`revoked_at\` IS NULL
      AND TRIM(COALESCE(\`scope\`, '')) <> ''
      AND (' ' || \`scope\` || ' ') NOT LIKE '% runs %';`)
}

/**
 * Takes the scope back from every client with a Claude redirect and from its tokens. As for the
 * publish grant, a `runs` an admin ticked by hand on a Claude client is taken too.
 */
export async function revokeRunsFromClaude(db: Db): Promise<void> {
  await db.run(sql`DELETE FROM \`oauth_clients_scopes\`
    WHERE \`value\` = 'runs' AND \`parent_id\` IN (${WITH_CLAUDE_REDIRECT});`)
  await db.run(sql`UPDATE \`oauth_tokens\`
    SET \`scope\` = TRIM(REPLACE(' ' || COALESCE(\`scope\`, '') || ' ', ' runs ', ' '))
    WHERE \`client_id\` IN (${WITH_CLAUDE_REDIRECT});`)
}

/**
 * Adds the run's report and keeper mark (`agent_runs.report`, `is_keeper`, `kept_for`) and, on
 * events and posts and their versions, the run an AI agent's suggestion came from
 * (`agent_run_id`) and the run an item was reviewed from (`source_run_id`), which keep those runs
 * for good once the item is published. Every run already stored starts unmarked: nothing published
 * names it yet. Then gives the Claude client the `runs` scope (above).
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`posts\` ADD \`agent_run_id\` text;`)
  await db.run(sql`ALTER TABLE \`posts\` ADD \`source_run_id\` text;`)
  await db.run(sql`CREATE INDEX \`posts_agent_run_id_idx\` ON \`posts\` (\`agent_run_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_source_run_id_idx\` ON \`posts\` (\`source_run_id\`);`)
  await db.run(sql`ALTER TABLE \`_posts_v\` ADD \`version_agent_run_id\` text;`)
  await db.run(sql`ALTER TABLE \`_posts_v\` ADD \`version_source_run_id\` text;`)
  await db.run(
    sql`CREATE INDEX \`_posts_v_version_version_agent_run_id_idx\` ON \`_posts_v\` (\`version_agent_run_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_posts_v_version_version_source_run_id_idx\` ON \`_posts_v\` (\`version_source_run_id\`);`,
  )
  await db.run(sql`ALTER TABLE \`events\` ADD \`agent_run_id\` text;`)
  await db.run(sql`ALTER TABLE \`events\` ADD \`source_run_id\` text;`)
  await db.run(sql`CREATE INDEX \`events_agent_run_id_idx\` ON \`events\` (\`agent_run_id\`);`)
  await db.run(sql`CREATE INDEX \`events_source_run_id_idx\` ON \`events\` (\`source_run_id\`);`)
  await db.run(sql`ALTER TABLE \`_events_v\` ADD \`version_agent_run_id\` text;`)
  await db.run(sql`ALTER TABLE \`_events_v\` ADD \`version_source_run_id\` text;`)
  await db.run(
    sql`CREATE INDEX \`_events_v_version_version_agent_run_id_idx\` ON \`_events_v\` (\`version_agent_run_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_events_v_version_version_source_run_id_idx\` ON \`_events_v\` (\`version_source_run_id\`);`,
  )
  await db.run(sql`ALTER TABLE \`agent_runs\` ADD \`report\` text;`)
  await db.run(sql`ALTER TABLE \`agent_runs\` ADD \`is_keeper\` integer DEFAULT false;`)
  await db.run(sql`ALTER TABLE \`agent_runs\` ADD \`kept_for\` text;`)
  await db.run(sql`CREATE INDEX \`agent_runs_is_keeper_idx\` ON \`agent_runs\` (\`is_keeper\`);`)
  await grantRunsToClaude(db)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await revokeRunsFromClaude(db)
  await db.run(sql`DROP INDEX \`posts_agent_run_id_idx\`;`)
  await db.run(sql`DROP INDEX \`posts_source_run_id_idx\`;`)
  await db.run(sql`ALTER TABLE \`posts\` DROP COLUMN \`agent_run_id\`;`)
  await db.run(sql`ALTER TABLE \`posts\` DROP COLUMN \`source_run_id\`;`)
  await db.run(sql`DROP INDEX \`_posts_v_version_version_agent_run_id_idx\`;`)
  await db.run(sql`DROP INDEX \`_posts_v_version_version_source_run_id_idx\`;`)
  await db.run(sql`ALTER TABLE \`_posts_v\` DROP COLUMN \`version_agent_run_id\`;`)
  await db.run(sql`ALTER TABLE \`_posts_v\` DROP COLUMN \`version_source_run_id\`;`)
  await db.run(sql`DROP INDEX \`events_agent_run_id_idx\`;`)
  await db.run(sql`DROP INDEX \`events_source_run_id_idx\`;`)
  await db.run(sql`ALTER TABLE \`events\` DROP COLUMN \`agent_run_id\`;`)
  await db.run(sql`ALTER TABLE \`events\` DROP COLUMN \`source_run_id\`;`)
  await db.run(sql`DROP INDEX \`_events_v_version_version_agent_run_id_idx\`;`)
  await db.run(sql`DROP INDEX \`_events_v_version_version_source_run_id_idx\`;`)
  await db.run(sql`ALTER TABLE \`_events_v\` DROP COLUMN \`version_agent_run_id\`;`)
  await db.run(sql`ALTER TABLE \`_events_v\` DROP COLUMN \`version_source_run_id\`;`)
  await db.run(sql`DROP INDEX \`agent_runs_is_keeper_idx\`;`)
  await db.run(sql`ALTER TABLE \`agent_runs\` DROP COLUMN \`report\`;`)
  await db.run(sql`ALTER TABLE \`agent_runs\` DROP COLUMN \`is_keeper\`;`)
  await db.run(sql`ALTER TABLE \`agent_runs\` DROP COLUMN \`kept_for\`;`)
}
