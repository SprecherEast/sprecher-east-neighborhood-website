import type { OwnersWordFlows, PublishStores, TakeBackStores } from '../../domain/ownersWordPorts'
import { publishItem } from './publishItem'
import { unpublishItem } from './unpublishItem'

/**
 * The flows the two tools on the owner's word ask of the core (#1934), bound to one request's
 * stores: the review desks' read, publish and take-back, and the run log's owner read. `cms.ts`
 * binds it with the clock, and each tool is given only its own flow; the use cases' tests run them
 * on fakes.
 */
export const ownersWordFlows = (
  stores: PublishStores & TakeBackStores,
  now: () => Date,
): OwnersWordFlows => ({
  publishItem: (caller, request) => publishItem(stores, caller, request, now()),
  unpublishItem: (caller, request) => unpublishItem(stores, caller, request, now()),
})
