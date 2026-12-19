import type { ItemId } from '@/platform/lib'

import type { Caller } from './caller'
import type { SUGGESTION_COLLECTIONS } from './suggestion'

/*
 * Pictures on a draft the caller filed (#2044): the scout places approved library pictures on its
 * own waiting draft, as the owner's `setPictures` does on his word (#1671), never on anyone else's.
 * The library itself is the area's `PictureLibrary` port (`ports.ts`), which both flows read.
 */

/** Which draft and which pictures, as the tool's checked arguments give them. */
export type DraftPicturesRequest = {
  collection: (typeof SUGGESTION_COLLECTIONS)[number]
  id: ItemId
  /** The draft's exact title, so the right item is changed. */
  title: string
  /** Library names, in order: the first is the cover; each other one fills its `[picture: name]` line. */
  pictures: readonly string[]
}

/** Pictures placed: the cover and the names that filled a line of the text. */
export type DraftPicturesSet = {
  status: 'pictures-set'
  collection: (typeof SUGGESTION_COLLECTIONS)[number]
  id: ItemId
  cover: string
  inText: string[]
}

/**
 * Pictures refused: no waiting draft of the caller's own run with that id and title, one answer for
 * every reason (`not-found`); a list the library or the text can't take (`pictures`, with the
 * words of `planPictures`); or a save the store would not make (`not-saved`).
 */
export type DraftPicturesRefusal =
  { refused: 'not-found' } | { refused: 'pictures'; problem: string } | { refused: 'not-saved' }

/** The flow `setDraftPictures` asks of the core, bound to one request's stores by `cms.ts`. */
export type DraftPictureFlows = {
  setDraftPictures(
    caller: Caller | null,
    request: DraftPicturesRequest,
  ): Promise<DraftPicturesSet | DraftPicturesRefusal>
}
