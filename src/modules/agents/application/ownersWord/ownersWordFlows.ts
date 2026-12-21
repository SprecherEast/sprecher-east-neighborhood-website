import type {
  OwnersWordFlows,
  PicturesStores,
  PublishStores,
  RevisionStores,
  TakeBackStores,
} from '../../domain/ownersWordPorts'
import { draftRevision } from './draftRevision'
import { publishItem } from './publishItem'
import { setPictures } from './setPictures'
import { unpublishItem } from './unpublishItem'

/** Each flow's own stores of one request: nothing one flow is given reaches another. */
export type OwnersWordStores = {
  publish: PublishStores
  takeBack: TakeBackStores
  revise: RevisionStores
  pictures: PicturesStores
}

/**
 * The flows the four tools on the owner's word ask of the core (#1934, #1935), each bound to its
 * own stores of one request (least privilege): publishing to the review desks' read and publish
 * and the run log's owner read, taking back to the desks' read and take-back alone, a revision to
 * the desks' read and draft save and the body readers, pictures to the desks' read and draft save,
 * the approved library and the categories' lineage. `cms.ts` binds them with the clock and the ids
 * of the picture blocks they place, and each tool is given only its own flow; the use cases' tests
 * run them on fakes.
 */
export const ownersWordFlows = (
  stores: OwnersWordStores,
  now: () => Date,
  newId: () => string,
): OwnersWordFlows => ({
  publishItem: (caller, request) => publishItem(stores.publish, caller, request, now()),
  unpublishItem: (caller, request) => unpublishItem(stores.takeBack, caller, request, now()),
  draftRevision: (caller, request) => draftRevision(stores.revise, caller, request, now(), newId),
  setPictures: (caller, request) => setPictures(stores.pictures, caller, request, now(), newId),
})
