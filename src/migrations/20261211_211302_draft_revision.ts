import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-sqlite'

/**
 * The key box the MCP plugin adds for `draftRevision` (#1488). It stays inert on keys, which are
 * never offered the tool; no scope is granted, since the Claude connection already holds `publish`.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` ADD \`payload_mcp_tool_draft_revision\` integer DEFAULT true;`,
  )
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` DROP COLUMN \`payload_mcp_tool_draft_revision\`;`,
  )
}
