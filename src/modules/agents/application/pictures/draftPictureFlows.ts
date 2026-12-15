import type { DraftPictureFlows } from '../../domain/draftPicturePorts'
import { type DraftPictureStores, setDraftPictures } from './setDraftPictures'

/**
 * The flow `setDraftPictures` asks of the core (#2044), bound to one request's stores: the review
 * desks' read and draft save, the run log and the picture library. `cms.ts` binds it, with the clock
 * and the ids of the picture blocks it places; the use case's tests run it on fakes.
 */
export const draftPictureFlows = (
  stores: DraftPictureStores,
  now: () => Date,
  newId: () => string,
): DraftPictureFlows => ({
  setDraftPictures: (caller, request) => setDraftPictures(stores, caller, request, now(), newId),
})
