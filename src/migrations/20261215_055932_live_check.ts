import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

/**
 * The live check (#1977): three columns on the review log, for each item the site's publisher put
 * live: what checking its page and links on the live site came to (`live_check`, indexed, empty
 * until it runs), when, and how often it had to wait. Nothing existing changes; a review already
 * published gets its live check on the publisher's next pass.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`agent_reviews\` ADD \`live_check\` text;`)
  await db.run(sql`ALTER TABLE \`agent_reviews\` ADD \`live_checked_at\` text;`)
  await db.run(sql`ALTER TABLE \`agent_reviews\` ADD \`live_check_tries\` numeric DEFAULT 0;`)
  await db.run(
    sql`CREATE INDEX \`agent_reviews_live_check_idx\` ON \`agent_reviews\` (\`live_check\`);`,
  )
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX \`agent_reviews_live_check_idx\`;`)
  await db.run(sql`ALTER TABLE \`agent_reviews\` DROP COLUMN \`live_check\`;`)
  await db.run(sql`ALTER TABLE \`agent_reviews\` DROP COLUMN \`live_checked_at\`;`)
  await db.run(sql`ALTER TABLE \`agent_reviews\` DROP COLUMN \`live_check_tries\`;`)
}
