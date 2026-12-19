import type { ItemId, RichTextValue } from '@/platform/lib'

import { type Caller, isOwnersConnection } from '../../domain/caller'
import type {
  OwnersWordRefusal,
  PicturesRequest,
  PicturesSet,
  PicturesStores,
} from '../../domain/ownersWordPorts'
import type { PictureMedia } from '../../domain/ports'
import {
  markersIn,
  misplacedLine,
  misplacedLinesIn,
  picturesDecision,
  placePictures,
  planProblem,
} from '../../domain/pictures'
import { canPublish } from '../../domain/publishOnRequest'
import { canPublishRevision } from '../../domain/revision'
import type { AnyCollectionDesk } from '../../domain/reviewDesks'
import { pickCategoryPicture } from '../../domain/suggestion'

/** The picture its categories give an item filed under them, or none when it has no category. */
async function categoryPicture(
  categories: PicturesStores['categories'],
  ids: readonly ItemId[],
): Promise<ItemId | null> {
  if (ids.length === 0) return null
  return pickCategoryPicture(ids, await categories.findLineage(ids))
}

/**
 * Puts approved library pictures on the item the owner named (#1671, #1935), with every step in
 * this order: the owner's connection, before anything is read (`isOwnersConnection`); the item, a
 * suggestion waiting in the review queue (`canPublish`) or a live item's revision `draftRevision`
 * drafted (`canPublishRevision`, #1488), named by its exact title; a `[picture: name]` line where
 * no picture can go, which stops any list but an empty one; the list, against the library's names
 * and the text's lines (`planProblem`); then each name's media item, made from the library file
 * the first time (`mediaOf`), and the one save. The first picture is the cover and the link
 * preview, each other one fills its line; with no cover, a revision gets the live cover and link
 * preview back and a suggestion its categories' picture. On a revision only a draft version is
 * saved, so the live version stays up. Each refusal changes nothing and comes back as a value; a
 * store's failure rejects as it came.
 */
export async function setPictures(
  { desks, library, categories }: PicturesStores,
  caller: Caller | null,
  { collection, id, title, pictures }: PicturesRequest,
  now: Date,
  newId: () => string,
): Promise<PicturesSet | OwnersWordRefusal> {
  if (!isOwnersConnection(caller)) return { refused: 'not-allowed' }
  const desk: AnyCollectionDesk<'read' | 'saveDraft'> = desks[collection]
  const item = await desk.read(id)
  // A held suggestion, or a live item's pending revision named by its own title (#1488)
  const revision = item !== null && canPublishRevision(item.state, title)
  if (!item || !(revision || canPublish(item.state, title))) return { refused: 'not-a-held-draft' }
  const { draft } = item

  // A line beside other words, or in a list, a heading or a block, can't take a picture; an
  // empty list only takes pictures out
  const [misplaced] = pictures.length > 0 ? misplacedLinesIn(draft.body) : []
  if (misplaced) {
    return { refused: 'picture-line', problem: misplacedLine(misplaced, 'changed', revision) }
  }
  const markers = markersIn(draft.body)
  const problem = planProblem(pictures, await library.names(), markers)
  if (problem) return { refused: 'pictures', problem }

  // Every name is in the library now; each becomes its media item, made on first use
  const media = new Map<string, PictureMedia>()
  for (const name of pictures) media.set(name, await library.mediaOf(name))
  const [cover] = pictures
  // With no cover, a revision gets the live cover back, and a suggestion its category's picture
  const coverId = cover
    ? (media.get(cover)?.id ?? null)
    : revision
      ? item.livePictures.coverId
      : await categoryPicture(categories, draft.categoryIds)
  // The pictures the text asks for, the cover included where a line names it
  const inText = new Map(
    [...media].filter(([name]) => markers.includes(name)).map(([name, m]) => [name, m.inBody]),
  )

  const answer = await desk.saveDraft(
    id,
    {
      coverId,
      body: placePictures(draft.body, inText, newId) as RichTextValue,
      // Posts and events both build their link preview from its own picture; with no cover, a
      // revision gets the live one back, which staff may have chosen apart from the cover
      previewImageId: cover || !revision ? coverId : item.livePictures.previewImageId,
    },
    // On a revision only the draft version changes; the live version stays up
    { decision: picturesDecision(caller.id, now, pictures), versionOnly: revision },
  )
  if (answer.status !== 'saved') return { refused: 'not-saved' }
  return {
    status: 'pictures-set',
    collection,
    id,
    cover: cover ?? null,
    inText: [...inText.keys()],
    by: caller.id,
  }
}
