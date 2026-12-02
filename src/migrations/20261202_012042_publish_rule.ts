import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`publish_rule_settings\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`direct_publishing\` integer DEFAULT false,
  	\`updated_at\` text,
  	\`created_at\` text
  );
  `)
  await db.run(sql`CREATE TABLE \`publish_rule_settings_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`categories_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`publish_rule_settings\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`categories_id\`) REFERENCES \`categories\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`CREATE INDEX \`publish_rule_settings_rels_order_idx\` ON \`publish_rule_settings_rels\` (\`order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`publish_rule_settings_rels_parent_idx\` ON \`publish_rule_settings_rels\` (\`parent_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`publish_rule_settings_rels_path_idx\` ON \`publish_rule_settings_rels\` (\`path\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`publish_rule_settings_rels_categories_id_idx\` ON \`publish_rule_settings_rels\` (\`categories_id\`);`,
  )
  await db.run(sql`ALTER TABLE \`posts\` ADD \`publish_decision\` text;`)
  await db.run(sql`ALTER TABLE \`_posts_v\` ADD \`version_publish_decision\` text;`)
  await db.run(sql`ALTER TABLE \`events\` ADD \`publish_decision\` text;`)
  await db.run(sql`ALTER TABLE \`_events_v\` ADD \`version_publish_decision\` text;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`publish_rule_settings_rels\`;`)
  await db.run(sql`DROP TABLE \`publish_rule_settings\`;`)
  await db.run(sql`ALTER TABLE \`posts\` DROP COLUMN \`publish_decision\`;`)
  await db.run(sql`ALTER TABLE \`_posts_v\` DROP COLUMN \`version_publish_decision\`;`)
  await db.run(sql`ALTER TABLE \`events\` DROP COLUMN \`publish_decision\`;`)
  await db.run(sql`ALTER TABLE \`_events_v\` DROP COLUMN \`version_publish_decision\`;`)
}
