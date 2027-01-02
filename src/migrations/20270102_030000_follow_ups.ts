import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

/**
 * The follow-ups list (#2284): the `follow_ups` table, the link from each to its post, event or
 * page, the column that lets Payload lock one for editing, and a box on each MCP key for each of
 * the two tools that reach the list. Nothing existing changes, and the list starts empty: the
 * hourly job fills it from the published timelines.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`follow_ups\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`check\` text NOT NULL,
  	\`look_at\` text NOT NULL,
  	\`note\` text,
  	\`next_look\` text NOT NULL,
  	\`expected\` text,
  	\`status\` text DEFAULT 'open' NOT NULL,
  	\`last_looked_at\` text,
  	\`milestone\` text,
  	\`last_day\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`CREATE INDEX \`follow_ups_next_look_idx\` ON \`follow_ups\` (\`next_look\`);`)
  await db.run(sql`CREATE INDEX \`follow_ups_status_idx\` ON \`follow_ups\` (\`status\`);`)
  await db.run(
    sql`CREATE UNIQUE INDEX \`follow_ups_milestone_idx\` ON \`follow_ups\` (\`milestone\`);`,
  )
  await db.run(sql`CREATE INDEX \`follow_ups_updated_at_idx\` ON \`follow_ups\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`follow_ups_created_at_idx\` ON \`follow_ups\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`follow_ups_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`posts_id\` integer,
  	\`events_id\` integer,
  	\`pages_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`follow_ups\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`posts_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`events_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`pages_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`follow_ups_rels_order_idx\` ON \`follow_ups_rels\` (\`order\`);`)
  await db.run(
    sql`CREATE INDEX \`follow_ups_rels_parent_idx\` ON \`follow_ups_rels\` (\`parent_id\`);`,
  )
  await db.run(sql`CREATE INDEX \`follow_ups_rels_path_idx\` ON \`follow_ups_rels\` (\`path\`);`)
  await db.run(
    sql`CREATE INDEX \`follow_ups_rels_posts_id_idx\` ON \`follow_ups_rels\` (\`posts_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`follow_ups_rels_events_id_idx\` ON \`follow_ups_rels\` (\`events_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`follow_ups_rels_pages_id_idx\` ON \`follow_ups_rels\` (\`pages_id\`);`,
  )
  await db.run(
    sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`follow_ups_id\` integer REFERENCES follow_ups(id) ON UPDATE no action ON DELETE cascade;`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_follow_ups_id_idx\` ON \`payload_locked_documents_rels\` (\`follow_ups_id\`);`,
  )
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` ADD \`payload_mcp_tool_find_follow_ups\` integer DEFAULT true;`,
  )
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` ADD \`payload_mcp_tool_save_follow_ups\` integer DEFAULT true;`,
  )
}

/**
 * Rolls back: forgets the edit locks that point at a follow-up, drops the lock's column and the two
 * boxes, then the list's tables, the links first, so nothing still points at what is dropped.
 */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(
    sql`DELETE FROM \`payload_locked_documents\` WHERE \`id\` IN (SELECT \`parent_id\` FROM \`payload_locked_documents_rels\` WHERE \`follow_ups_id\` IS NOT NULL);`,
  )
  await db.run(sql`DROP INDEX \`payload_locked_documents_rels_follow_ups_id_idx\`;`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` DROP COLUMN \`follow_ups_id\`;`)
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` DROP COLUMN \`payload_mcp_tool_find_follow_ups\`;`,
  )
  await db.run(
    sql`ALTER TABLE \`payload_mcp_api_keys\` DROP COLUMN \`payload_mcp_tool_save_follow_ups\`;`,
  )
  await db.run(sql`DROP TABLE \`follow_ups_rels\`;`)
  await db.run(sql`DROP TABLE \`follow_ups\`;`)
}
