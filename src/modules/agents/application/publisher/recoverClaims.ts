import type { ItemId } from '@/platform/lib'

import { claimsLeftBefore, PUBLISHER_HOLD, publishedLineOf } from '../../domain/autoPublish'
import type { PendingReview } from '../../domain/publisherPorts'
import { deskOf, hold, type PublisherStores } from './publisherStores'

/** What recovering one claim came to: settled or given back, or kept with its item live, unconfirmed. */
type Recovered = 'recovered' | 'liveUnreviewed'

/**
 * Settles or frees one claim a pass left behind when it stopped between claiming a review and
 * settling it (#1976). An item live with this review's published line is asked which version that
 * publish put live (`confirmLive`, as the desk's publish asks it): the reviewed one settles it
 * published; another one is taken back (or left live, when someone published it just before) and
 * held as stale; when the desk can't tell, or can't take it back, the claim stays for the next pass
 * (`liveUnreviewed`, which the desk has logged as an error). Otherwise it is held as stale (or gone)
 * when the item changed since the review or is no longer stored, and else given back as pending,
 * for the pass to take through every check again. An item that can't be read leaves the claim as
 * it is, for a later pass.
 */
async function recoverClaim(
  stores: PublisherStores,
  review: PendingReview,
  now: Date,
): Promise<Recovered> {
  const desk = deskOf(stores, review)
  const item = await desk.read(review.item)
  const claimed = { claimed: true }
  if (!item) {
    await hold(stores, review, [PUBLISHER_HOLD.gone], now, { ...claimed, itemStored: false })
    return 'recovered'
  }
  const { state } = item
  const decision = publishedLineOf(state.publishDecision, review)
  if (state.liveStatus === 'published' && decision !== null) {
    const live = await desk.confirmLive(review.item, { decision, version: review.version })
    if (live.status === 'liveUnreviewed') return 'liveUnreviewed'
    if (live.status === 'stale') await hold(stores, review, [PUBLISHER_HOLD.stale], now, claimed)
    else {
      const at = now.toISOString()
      await stores.reviews.settleClaim(review.id, { status: 'published', reasons: [], at })
    }
  } else if (state.latestVersion !== review.version) {
    await hold(stores, review, [PUBLISHER_HOLD.stale], now, claimed)
  } else await stores.reviews.release(review.id)
  return 'recovered'
}

/**
 * Every claim left behind by a pass that stopped, each settled, freed or kept: the ids it settled
 * or freed, and those kept because their item is live and what went live is not confirmed.
 */
export async function recoverClaims(
  stores: PublisherStores,
  now: Date,
): Promise<Record<Recovered, ItemId[]>> {
  const reached: Record<Recovered, ItemId[]> = { recovered: [], liveUnreviewed: [] }
  for (const review of await stores.reviews.claimedBefore(claimsLeftBefore(now))) {
    try {
      reached[await recoverClaim(stores, review, now)].push(review.id)
    } catch {
      // Left as it is, for a later pass
    }
  }
  return reached
}
