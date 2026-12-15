import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-sqlite'

import { CLAUDE_CLIENTS } from './20261202_075615_publish_on_request'

type Db = MigrateUpArgs['db']
type SQL = ReturnType<typeof sql>

/**
 * The reviewer's and the scout's own connections (#2044). Each is an agent account with a public
 * PKCE OAuth client: no secret, and a client ID generated here as the Admin hook generates one
 * (`mcp_` and 32 hex digits). The reviewer holds read and review, the scout read, suggest and runs,
 * so the server keeps them apart and neither can publish. Their redirect addresses are copied from
 * the Claude client at migration time (claude.ai and claude.com only, at most five, as the field
 * allows); on a database with no Claude client nothing is created. The owner then adds each as a
 * custom connector in Claude (docs/architecture/agent-oauth.md). The accounts use the reserved
 * `.invalid` domain: they have no inbox and no password, and never sign in. Both clients now have a
 * Claude redirect address, so a later migration that finds "the Claude client" that way
 * (`CLAUDE_CLIENTS`) must leave these two out, or it would widen the reviewer or the scout.
 */
export const CONNECTIONS = [
  {
    email: 'reviewer@agents.invalid',
    name: 'Sprecher East reviewer',
    client: 'Claude reviewer',
    scopes: ['read', 'review'],
  },
  {
    email: 'scout@agents.invalid',
    name: 'Sprecher East scout',
    client: 'Claude scout',
    scopes: ['read', 'suggest', 'runs'],
  },
] as const

const CLAUDE_REDIRECTS = sql`SELECT DISTINCT \`uri\` FROM \`oauth_clients_redirect_uris\`
  WHERE \`_parent_id\` IN (${CLAUDE_CLIENTS})
    AND (\`uri\` LIKE 'https://claude.ai/%' OR \`uri\` LIKE 'https://claude.com/%')
  ORDER BY \`uri\` LIMIT 5`

const accountOf = (email: string) =>
  sql`SELECT \`id\` FROM \`users\` WHERE \`email\` = ${email} AND \`role\` = 'agent'`

/** The connection's clients: the ones bound to its account, so a rerun never makes a second. */
const clientsOf = (email: string) =>
  sql`SELECT \`id\` FROM \`oauth_clients\` WHERE \`agent_id\` IN (${accountOf(email)})`

/** Clients of the connection that hold nothing yet: the ones this run just made. */
const bare = (email: string, table: SQL, parent: SQL) =>
  sql`SELECT c.\`id\` FROM \`oauth_clients\` c WHERE c.\`id\` IN (${clientsOf(email)})
    AND NOT EXISTS (SELECT 1 FROM ${table} t WHERE t.${parent} = c.\`id\`)`

export async function addConnections(db: Db): Promise<void> {
  const claude = (await db.all(sql`${CLAUDE_CLIENTS} LIMIT 1`)) as unknown[]
  if (claude.length === 0) return
  for (const connection of CONNECTIONS) {
    const { email } = connection
    await db.run(sql`INSERT INTO \`users\` (\`email\`, \`name\`, \`role\`)
      SELECT ${email}, ${connection.name}, 'agent'
      WHERE NOT EXISTS (SELECT 1 FROM \`users\` WHERE \`email\` = ${email});`)
    await db.run(sql`INSERT INTO \`oauth_clients\` (\`name\`, \`client_id\`, \`agent_id\`, \`enabled\`)
      SELECT ${connection.client}, 'mcp_' || lower(hex(randomblob(16))), u.\`id\`, 1
      FROM \`users\` u WHERE u.\`id\` IN (${accountOf(email)})
        AND NOT EXISTS (SELECT 1 FROM \`oauth_clients\` c WHERE c.\`agent_id\` = u.\`id\`);`)
    await db.run(sql`INSERT INTO \`oauth_clients_redirect_uris\` (\`_order\`, \`_parent_id\`, \`id\`, \`uri\`)
      SELECT ROW_NUMBER() OVER (ORDER BY r.\`uri\`), c.\`id\`, lower(hex(randomblob(12))), r.\`uri\`
      FROM (${bare(email, sql`\`oauth_clients_redirect_uris\``, sql`\`_parent_id\``)}) c,
        (${CLAUDE_REDIRECTS}) r;`)
    const scopes = sql.join(
      connection.scopes.map((scope, index) => sql`SELECT ${index + 1} AS \`n\`, ${scope} AS \`v\``),
      sql` UNION ALL `,
    )
    await db.run(sql`INSERT INTO \`oauth_clients_scopes\` (\`order\`, \`parent_id\`, \`value\`)
      SELECT s.\`n\`, c.\`id\`, s.\`v\`
      FROM (${bare(email, sql`\`oauth_clients_scopes\``, sql`\`parent_id\``)}) c, (${scopes}) s;`)
  }
}

/** What an account still answers for: with any of it, rolling back keeps the account. */
const STILL_USED = sql`
  EXISTS (SELECT 1 FROM \`agent_runs\` r WHERE r.\`agent_id\` = u.\`id\`)
  OR EXISTS (SELECT 1 FROM \`agent_review_items\` i WHERE i.\`agent_id\` = u.\`id\`)
  OR EXISTS (SELECT 1 FROM \`agent_reviews\` v WHERE v.\`reviewer_id\` = u.\`id\`)
  OR EXISTS (SELECT 1 FROM \`payload_mcp_api_keys\` k WHERE k.\`user_id\` = u.\`id\`)
  OR EXISTS (SELECT 1 FROM \`oauth_clients\` c WHERE c.\`agent_id\` = u.\`id\`)
  OR EXISTS (SELECT 1 FROM \`oauth_tokens\` t WHERE t.\`agent_id\` = u.\`id\` OR t.\`consented_by_id\` = u.\`id\`)`

/**
 * Takes both connections away: their tokens (so nothing signed in through them still works) and
 * their clients, then each account unless it still answers for a run, a draft, a review, a key or
 * another client, which keeps its author; applying again reuses it. `review` is taken from every
 * client and key, since the code before this migration does not know the scope.
 */
export async function removeConnections(db: Db): Promise<void> {
  for (const { email } of CONNECTIONS) {
    await db.run(sql`DELETE FROM \`oauth_tokens\` WHERE \`client_id\` IN (${clientsOf(email)});`)
    await db.run(sql`DELETE FROM \`oauth_clients\` WHERE \`id\` IN (${clientsOf(email)});`)
    await db.run(sql`DELETE FROM \`users\` WHERE \`id\` IN (
      SELECT u.\`id\` FROM \`users\` u WHERE u.\`id\` IN (${accountOf(email)}) AND NOT (${STILL_USED}));`)
  }
  await db.run(sql`DELETE FROM \`oauth_clients_scopes\` WHERE \`value\` = 'review';`)
  await db.run(sql`DELETE FROM \`payload_mcp_api_keys_scopes\` WHERE \`value\` = 'review';`)
}

/** The key boxes the MCP plugin adds for the three new tools, then the two connections. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` ADD \`payload_mcp_tool_set_draft_pictures\` integer DEFAULT true;`,
  )
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` ADD \`payload_mcp_tool_find_review_queue\` integer DEFAULT true;`,
  )
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` ADD \`payload_mcp_tool_record_review\` integer DEFAULT true;`,
  )
  await addConnections(db)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await removeConnections(db)
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` DROP COLUMN \`payload_mcp_tool_set_draft_pictures\`;`,
  )
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` DROP COLUMN \`payload_mcp_tool_find_review_queue\`;`,
  )
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` DROP COLUMN \`payload_mcp_tool_record_review\`;`,
  )
}
