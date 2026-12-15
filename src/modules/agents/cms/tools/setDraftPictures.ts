import { APIError, type PayloadRequest } from 'payload'
import { z } from 'zod'

import { toItemId } from '@/platform/payload/storedId'

import { NOT_OWN_DRAFT } from '../../domain/draftPictures'
import { MAX_PICTURES, PICTURE_NAME } from '../../domain/pictures'
import { NOT_SAVED } from '../../domain/publishOnRequest'
import type { DraftPictureFlowsFor } from '../flows'
import { callerOfRequest, requireScope } from '../scopes'
import { itemShape } from './publishItem'
import { answerId, toToolAnswer } from './runs'

/**
 * Pictures on the caller's own draft (#2044): the scout, with `suggest`, puts pictures from the
 * approved library on a suggestion its own run filed while it waits for review, as the owner's
 * `setPictures` does on his word (#1671). Never on another agent's draft, a live item, or one that
 * was ever published or taken back; never a file or a link, only library names. The flow is the
 * `setDraftPictures` use case; this edge reads the input, hands it the caller the server checked,
 * words its answer and logs what it placed.
 */

const shape = {
  ...itemShape,
  title: itemShape.title.describe('The draft’s exact title, as you filed it.'),
  pictures: z
    .array(z.string().regex(PICTURE_NAME).max(80))
    .min(1)
    .max(MAX_PICTURES)
    .describe(
      'Names of pictures in the approved library, in order: the first is the cover; each ' +
        'other one goes where the draft’s text has a line [picture: name].',
    ),
}
const input = z.object(shape).strict()

export async function placeDraftPictures(
  req: PayloadRequest,
  { id, ...args }: z.infer<typeof input>,
  reach: DraftPictureFlowsFor,
) {
  requireScope(req, 'suggest')
  const caller = callerOfRequest(req)
  const placed = await reach(req).setDraftPictures(caller, { ...args, id: toItemId(id) })
  if ('refused' in placed) {
    const words =
      placed.refused === 'pictures'
        ? placed.problem
        : placed.refused === 'not-saved'
          ? NOT_SAVED
          : NOT_OWN_DRAFT
    throw new APIError(words, 400, null, true)
  }
  req.payload.logger.info(
    `Pictures set on its own draft: ${args.collection} ${id} by agent account ${caller?.id}: ` +
      args.pictures.join(', '),
  )
  return { ...placed, id: answerId(placed.id) }
}

/** The tool, given only its flow, which `cms.ts` binds to the review desks' read and draft save. */
export const setDraftPicturesTool = (reach: DraftPictureFlowsFor) => ({
  name: 'setDraftPictures',
  description:
    'Put pictures from the site’s approved library on a draft your own run filed with ' +
    'submitSuggestion, while it still waits for review, named by collection, id and exact title. ' +
    'Never on another agent’s draft or anything that is or was live. The first picture is the ' +
    'cover (card and link preview); each other one replaces a line [picture: name] in the ' +
    'draft’s text. It never uploads or fetches a picture. Calling it again replaces what it ' +
    'placed. Answers {"status":"pictures-set","collection","id","cover","inText"}.',
  parameters: shape,
  handler: async (args: Record<string, unknown>, req: PayloadRequest) =>
    toToolAnswer(await placeDraftPictures(req, input.parse(args), reach)),
})
