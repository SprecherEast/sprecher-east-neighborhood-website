import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-sqlite'

/**
 * Turns direct publishing on (#1658), the owner's word (2026-12-13, recorded on the issue): the
 * publish rule's switch on, with the Community category alone listed, replacing any list there.
 * Meetings, development, and taxes and budget stay off the list: city decisions, politics and money
 * wait for the owner. Site settings change only through a reviewed migration, never the browser
 * admin; an admin can still switch it off or change the list in Admin (Agents, Publish rule) at any
 * time, and the publisher reads both again before each publish. With no Community category it
 * switches it off and leaves the list, so it never stays on with another list. The categories go
 * in first, so a step that fails never leaves the switch on with another list.
 */
export const DIRECT_PUBLISHING_CATEGORY = 'community'

const NOW = sql`strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

const COMMUNITY = sql`SELECT \`id\` FROM \`categories\`
  WHERE \`slug\` = ${DIRECT_PUBLISHING_CATEGORY} ORDER BY \`id\` LIMIT 1`

/** The global's list, on every settings row (Payload keeps one). */
const clearCategories = sql`DELETE FROM \`publish_rule_settings_rels\` WHERE \`path\` = 'categories';`

const switchOff = sql`UPDATE \`publish_rule_settings\` SET \`direct_publishing\` = 0, \`updated_at\` = ${NOW};`

export async function up({ db, payload }: MigrateUpArgs): Promise<void> {
  const community = (await db.all(COMMUNITY)) as unknown[]
  if (community.length === 0) {
    await db.run(switchOff)
    payload.logger.warn('No Community category: direct publishing was switched off.')
    return
  }
  // A site that never saved the global has no row yet
  await db.run(sql`INSERT INTO \`publish_rule_settings\` (\`direct_publishing\`, \`updated_at\`, \`created_at\`)
    SELECT 0, ${NOW}, ${NOW} WHERE NOT EXISTS (SELECT 1 FROM \`publish_rule_settings\`);`)
  await db.run(clearCategories)
  await db.run(sql`INSERT INTO \`publish_rule_settings_rels\` (\`order\`, \`parent_id\`, \`path\`, \`categories_id\`)
    SELECT 1, s.\`id\`, 'categories', c.\`id\` FROM \`publish_rule_settings\` s, (${COMMUNITY}) c;`)
  await db.run(
    sql`UPDATE \`publish_rule_settings\` SET \`direct_publishing\` = 1, \`updated_at\` = ${NOW};`,
  )
}

/** Switches it off first, then clears the list. */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(switchOff)
  await db.run(clearCategories)
}
