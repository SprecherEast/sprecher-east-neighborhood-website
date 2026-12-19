import type { OwnersWordFlows, PublishStores, TakeBackStores } from '../../domain/ownersWordPorts'
import { publishItem } from './publishItem'
import { unpublishItem } from './unpublishItem'

/**
 * The flows the two tools on the owner's word ask of the core (#1934), each bound to its own stores
 * of one request (least privilege): publishing to the review desks' read and publish and the run
 * log's owner read, taking back to the desks' read and take-back alone. `cms.ts` binds them with the
 * clock, and each tool is given only its own flow; the use cases' tests run them on fakes.
 */
export const ownersWordFlows = (
  stores: { publish: PublishStores; takeBack: TakeBackStores },
  now: () => Date,
): OwnersWordFlows => ({
  publishItem: (caller, request) => publishItem(stores.publish, caller, request, now()),
  unpublishItem: (caller, request) => unpublishItem(stores.takeBack, caller, request, now()),
})
