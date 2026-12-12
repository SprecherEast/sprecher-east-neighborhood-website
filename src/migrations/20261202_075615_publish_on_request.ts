import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

type Db = MigrateUpArgs['db']

/** Clients with a redirect address on claude.ai or claude.com. */
export const WITH_CLAUDE_REDIRECT = sql`SELECT \`_parent_id\` FROM \`oauth_clients_redirect_uris\`
  WHERE \`uri\` LIKE 'https://claude.ai/%' OR \`uri\` LIKE 'https://claude.com/%'`

/**
 * The OAuth clients registered for Claude: switched on, with a redirect address on claude.ai or
 * claude.com. Local Scout and any other API key are not OAuth clients, so they are never here.
 */
export const CLAUDE_CLIENTS = sql`SELECT \`id\` FROM \`oauth_clients\` WHERE \`enabled\` = 1 AND \`id\` IN (${WITH_CLAUDE_REDIRECT})`

/**
 * Publishing on the owner's word (#1659). The owner approved this change in place of signing in
 * to give Claude the `publish` scope (2026-12-02), so it gives that scope once: to the Claude
 * client's record and to the tokens it already holds, which would otherwise need a new sign-in to
 * carry it. A token that holds no scope, or was revoked, is left as it is: it never had a power to
 * widen. The two key boxes the plugin adds for the new tools stay inert on keys, which are never
 * offered those tools. An admin can untick the scope at any time and it stops on the next call.
 */
export async function grantPublishToClaude(db: Db): Promise<void> {
  await db.run(sql`INSERT INTO \`oauth_clients_scopes\` (\`order\`, \`parent_id\`, \`value\`)
    SELECT COALESCE((SELECT MAX(s.\`order\`) FROM \`oauth_clients_scopes\` s WHERE s.\`parent_id\` = c.\`id\`), 0) + 1, c.\`id\`, 'publish'
    FROM \`oauth_clients\` c
    WHERE c.\`id\` IN (${CLAUDE_CLIENTS})
      AND NOT EXISTS (SELECT 1 FROM \`oauth_clients_scopes\` s WHERE s.\`parent_id\` = c.\`id\` AND s.\`value\` = 'publish');`)
  await db.run(sql`UPDATE \`oauth_tokens\`
    SET \`scope\` = TRIM(COALESCE(\`scope\`, '') || ' publish')
    WHERE \`client_id\` IN (${CLAUDE_CLIENTS})
      AND \`revoked_at\` IS NULL
      AND TRIM(COALESCE(\`scope\`, '')) <> ''
      AND (' ' || \`scope\` || ' ') NOT LIKE '% publish %';`)
}

/**
 * Takes the scope back from every client with a Claude redirect and from its tokens, switched on
 * or not, so a client switched off since the grant is not missed. Nothing records which grants
 * this migration added, so a `publish` an admin ticked by hand on a Claude client is taken too;
 * after a rollback an admin ticks it again where it is still wanted.
 */
export async function revokePublishFromClaude(db: Db): Promise<void> {
  await db.run(sql`DELETE FROM \`oauth_clients_scopes\`
    WHERE \`value\` = 'publish' AND \`parent_id\` IN (${WITH_CLAUDE_REDIRECT});`)
  await db.run(sql`UPDATE \`oauth_tokens\`
    SET \`scope\` = TRIM(REPLACE(' ' || COALESCE(\`scope\`, '') || ' ', ' publish ', ' '))
    WHERE \`client_id\` IN (${WITH_CLAUDE_REDIRECT});`)
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` ADD \`payload_mcp_tool_publish_item\` integer DEFAULT true;`,
  )
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` ADD \`payload_mcp_tool_unpublish_item\` integer DEFAULT true;`,
  )
  await grantPublishToClaude(db)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await revokePublishFromClaude(db)
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` DROP COLUMN \`payload_mcp_tool_publish_item\`;`,
  )
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` DROP COLUMN \`payload_mcp_tool_unpublish_item\`;`,
  )
}
