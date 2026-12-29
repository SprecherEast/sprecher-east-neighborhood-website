import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-sqlite'

type LinkCorrection = { title: string; wrong: string; right: string }

/** The resources whose link opened another page or none, as the live site had them. */
export const LINK_CORRECTIONS: readonly LinkCorrection[] = [
  {
    title: 'Door Creek Park',
    wrong: 'https://www.cityofmadison.com/parks/find-a-park/park.cfm?id=1255',
    right: 'https://www.cityofmadison.com/parks/find-a-park/door-creek',
  },
  {
    title: 'Elvehjem Sanctuary',
    wrong: 'https://www.cityofmadison.com/parks/find-a-park/park.cfm?id=1310',
    right: 'https://www.cityofmadison.com/parks/find-a-park/elvehjem-sanctuary',
  },
  {
    title: 'Madison Public Library — Pinney Branch',
    wrong: 'https://www.madisonpubliclibrary.org/locations/pinney',
    right: 'https://www.madisonpubliclibrary.org/locations/pinney-library',
  },
  {
    title: 'Streets Division — Recycling & Trash',
    wrong: 'https://www.cityofmadison.com/streets/recycling/',
    right: 'https://www.cityofmadison.com/streets/trash-recycling',
  },
  {
    title: 'City of Madison Neighborhood Associations',
    wrong: 'https://www.cityofmadison.com/neighborhoods/profile/neighborhoods.cfm',
    right: 'https://www.cityofmadison.com/dpced/planning/neighborhoods/organizations',
  },
]

/**
 * Moves one resource's link, only while its name and its link are both still the known ones, so an
 * editor's change is kept. The published record and its newest version are matched separately:
 * Admin opens the newest version, and saving it would bring the old link back. The modified dates
 * stay: Admin counts a waiting draft as unpublished only while it is newer than its record.
 */
async function moveLink(
  db: MigrateUpArgs['db'],
  { title, from, to }: { title: string; from: string; to: string },
): Promise<void> {
  await db.run(sql`UPDATE \`resources\` SET \`url\` = ${to}
    WHERE \`title\` = ${title} AND \`url\` = ${from};`)
  await db.run(sql`UPDATE \`_resources_v\` SET \`version_url\` = ${to}
    WHERE \`latest\` = 1 AND \`version_title\` = ${title} AND \`version_url\` = ${from};`)
}

/** Data only (#2207): the seed fills a new database, so a live record needs its own correction. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const { title, wrong, right } of LINK_CORRECTIONS) {
    await moveLink(db, { title, from: wrong, to: right })
  }
}

/** Puts the old addresses back, on records that still have the corrected ones. */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  for (const { title, wrong, right } of LINK_CORRECTIONS) {
    await moveLink(db, { title, from: right, to: wrong })
  }
}
