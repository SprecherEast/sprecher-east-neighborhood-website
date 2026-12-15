import type { ItemId } from '@/platform/lib'

import { carriesPublishedLine, claimsLeftBefore, PUBLISHER_HOLD } from '../../domain/autoPublish'
import type { PendingReview } from '../../domain/publisherPorts'
import { deskOf, hold, type PublisherStores } from './publisherStores'

/**
 * Settles or frees one claim a pass left behind when it stopped between claiming a review and
 * settling it (#1976): published when its item is live with this review's published line, held as
 * stale (or gone) when the item changed since the review or is no longer stored, and otherwise
 * given back as pending, for the pass to take through every check again. An item that can't be
 * read leaves the claim as it is, for a later pass.
 */
async function recoverClaim(stores: PublisherStores, review: PendingReview, now: Date) {
  const item = await deskOf(stores, review).read(review.item)
  const claimed = { claimed: true }
  if (!item) {
    return hold(stores, review, [PUBLISHER_HOLD.gone], now, { ...claimed, itemStored: false })
  }
  const { state } = item
  if (state.liveStatus === 'published' && carriesPublishedLine(state.publishDecision, review)) {
    const at = now.toISOString()
    return stores.reviews.settleClaim(review.id, { status: 'published', reasons: [], at })
  }
  if (state.latestVersion !== review.version) {
    return hold(stores, review, [PUBLISHER_HOLD.stale], now, claimed)
  }
  return stores.reviews.release(review.id)
}

/** Every claim left behind by a pass that stopped, each settled or freed; the ids it reached. */
export async function recoverClaims(stores: PublisherStores, now: Date): Promise<ItemId[]> {
  const recovered: ItemId[] = []
  for (const review of await stores.reviews.claimedBefore(claimsLeftBefore(now))) {
    try {
      await recoverClaim(stores, review, now)
      recovered.push(review.id)
    } catch {
      // Left as it is, for a later pass
    }
  }
  return recovered
}
