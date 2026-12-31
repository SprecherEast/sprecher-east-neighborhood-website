import type { PayloadRequest } from 'payload'

import { type ItemId, lastDecision, type LiveCheck, TAKEN_BACK_UNREVIEWED } from '@/platform/lib'

import { keysetSort } from './keyset'
import { toStoredId } from './storedId'
import { type Collection, readStored, versionToken, writeAsServer } from './suggestionRecord'

/*
 * Which version a publish that named one put live (#1976): Payload writes a publish onto whatever
 * version is the latest when it runs, so a save landing between the caller's read and that write
 * puts its own content live. The review desk's `publish` asks this right after its write, and the
 * site's publisher asks it again for a claim a stopped pass left behind (`ReviewDesk.confirmLive`).
 */

/** How many of the newest versions are looked through for the one a publish wrote. */
const VERSIONS_AFTER_A_PUBLISH = 10

/**
 * What the version right below the one the publish recorded with `decision` wrote is: `named` (it is
 * `version`, unchanged), `published` (a version someone else published), `other`, or `unknown` when
 * the history can't be read or doesn't show the two side by side. The version that publish wrote is
 * the published one whose record ends with `decision` while the one below it doesn't: every later
 * save carries the record forward, so it is the only one.
 */
async function liveOrigin(
  req: PayloadRequest,
  collection: Collection,
  stored: number,
  { decision, version }: { decision: string; version: string },
) {
  const history = await req.payload
    .findVersions({
      collection,
      where: { parent: { equals: stored } },
      sort: keysetSort('updatedAt', 'desc'),
      limit: VERSIONS_AFTER_A_PUBLISH,
      depth: 0,
      overrideAccess: true,
    })
    .catch((error: unknown) => {
      req.payload.logger.warn({ err: error }, `Version history not read: ${collection} ${stored}`)
      return null
    })
  const docs = history?.docs ?? []
  const endsWithIt = (at: number) =>
    lastDecision(docs[at]?.version.publishDecision ?? null) === decision
  const at = docs.findIndex(
    ({ version: content }, i) =>
      content._status === 'published' && endsWithIt(i) && !endsWithIt(i + 1),
  )
  const below = at >= 0 ? docs[at + 1] : undefined
  if (below === undefined) return 'unknown'
  if (versionToken(below) === version) return 'named'
  return below.version._status === 'published' ? 'published' : 'other'
}

/** Takes a live item back to the review queue with the fixed line; never throws. */
async function takeBackUnreviewed(
  req: PayloadRequest,
  collection: Collection,
  id: ItemId,
): Promise<LiveCheck> {
  try {
    const live = await readStored(req, collection, id)
    if (!live || live.state.liveStatus !== 'published') return { status: 'stale' }
    const back = { _status: 'draft', moderationStatus: 'suggested' }
    const answer = await writeAsServer(req, collection, live, back, TAKEN_BACK_UNREVIEWED)
    if (answer.status === 'saved') return { status: 'stale' }
  } catch (error) {
    req.payload.logger.warn({ err: error }, `Not read to take back: ${collection} ${id}`)
  }
  req.payload.logger.error(`Live and not taken back, staff must: ${collection} ${id}`)
  return { status: 'liveUnreviewed' }
}

/** `ReviewDesk.confirmLive` on Payload: what went live, taken back when it is not the one named. */
export async function checkLive(
  req: PayloadRequest,
  collection: Collection,
  id: ItemId,
  how: { decision: string; version: string },
): Promise<LiveCheck> {
  const stored = toStoredId(id)
  if (stored === null) return { status: 'stale' }
  const origin = await liveOrigin(req, collection, stored, how)
  if (origin === 'named') return { status: 'confirmed' }
  const { logger } = req.payload
  if (origin === 'unknown') {
    logger.error(`Which version went live is not known, so not confirmed: ${collection} ${stored}`)
    return { status: 'liveUnreviewed' }
  }
  // Staff or the owner published in between: what is live is theirs, so it stays
  if (origin === 'published') {
    logger.warn(`Someone published another version just before, left live: ${collection} ${stored}`)
    return { status: 'stale' }
  }
  logger.warn(`Another version went live than the one named, taken back: ${collection} ${stored}`)
  return takeBackUnreviewed(req, collection, id)
}
