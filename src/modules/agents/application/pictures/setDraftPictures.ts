import type {
  EventChanges,
  EventDraft,
  PostChanges,
  PostDraft,
  ReviewDesk,
  RichTextValue,
} from '@/platform/lib'

import type { Caller } from '../../domain/caller'
import {
  draftPicturesDecision,
  mayPlaceDraftPictures,
  NO_PICTURES,
} from '../../domain/draftPictures'
import { markersIn, placePictures, planProblem } from '../../domain/pictures'
import type {
  DraftPicturesRefusal,
  DraftPicturesRequest,
  DraftPicturesSet,
  PictureLibrary,
  PictureMedia,
} from '../../domain/draftPicturePorts'
import type { RunLog } from '../../domain/ports'

/** A review desk as this flow reaches it: the item's read and a draft save, nothing else. */
type DraftDesk<Draft, Changes> = Pick<ReviewDesk<Draft, Changes>, 'read' | 'saveDraft'>

/** The stores of one request placing pictures on a draft, each only as far as it needs. */
export type DraftPictureStores = {
  desks: { posts: DraftDesk<PostDraft, PostChanges>; events: DraftDesk<EventDraft, EventChanges> }
  runLog: Pick<RunLog, 'findOwnRun'>
  library: PictureLibrary
}

const refuse = (refused: 'not-found' | 'not-saved'): DraftPicturesRefusal => ({ refused })

/**
 * Puts approved library pictures on a draft the caller's own run filed (#2044), with every step in
 * this order: a caller the MCP address checked, holding `suggest`; the item, a suggestion waiting
 * under that exact title that was never live (`mayPlaceDraftPictures`); its filing run, stored and
 * owned by the caller; then the list, against the library and the text's `[picture: name]` lines
 * (`planProblem`, as `setPictures` reads it). The first picture is the cover and the link preview,
 * each other one fills its line, and one decision line names the caller and the pictures. Every
 * refusal changes nothing; a store's failure rejects as it came.
 */
export async function setDraftPictures(
  stores: DraftPictureStores,
  caller: Caller | null,
  request: DraftPicturesRequest,
  at: Date,
  newId: () => string,
): Promise<DraftPicturesSet | DraftPicturesRefusal> {
  if (caller === null || caller.credential === null || !caller.scopes.includes('suggest')) {
    return refuse('not-found')
  }
  const desk: DraftDesk<PostDraft & Partial<EventDraft>, PostChanges> =
    stores.desks[request.collection]
  const item = await desk.read(request.id)
  if (!item || !mayPlaceDraftPictures(item.state, request.title)) return refuse('not-found')
  const run = item.provenance.agentRunId
  if (run === null || (await stores.runLog.findOwnRun(run, caller.id)) === null) {
    return refuse('not-found')
  }

  const [cover] = request.pictures
  if (cover === undefined) return { refused: 'pictures', problem: NO_PICTURES }
  const markers = markersIn(item.draft.body)
  const problem = planProblem(request.pictures, await stores.library.names(), markers)
  if (problem) return { refused: 'pictures', problem }

  // Every name is in the library now; each becomes its media item, made on first use
  const media = new Map<string, PictureMedia>()
  for (const name of request.pictures) media.set(name, await stores.library.mediaOf(name))
  const inText = new Map(
    [...media].flatMap(([name, item]) => (markers.includes(name) ? [[name, item.inBody]] : [])),
  )
  const coverId = media.get(cover)?.id ?? null
  const answer = await desk.saveDraft(
    request.id,
    {
      coverId,
      previewImageId: coverId,
      body: placePictures(item.draft.body, inText, newId) as RichTextValue,
    },
    { decision: draftPicturesDecision(caller.id, at, request.pictures), versionOnly: false },
  )
  if (answer.status === 'refused') return refuse('not-saved')
  return {
    status: 'pictures-set',
    collection: request.collection,
    id: request.id,
    cover,
    inText: [...inText.keys()],
  }
}
