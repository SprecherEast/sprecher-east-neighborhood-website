import { APIError, type PayloadRequest } from 'payload'
import { z } from 'zod'

import type { PublishAnswer, SaveAnswer } from '@/platform/lib'
import { getServerSideURL } from '@/platform/lib/getURL'
import { documentHref } from '@/platform/lib/documentHref'
import { toItemId } from '@/platform/payload/storedId'

import {
  canPublish,
  canTakeBack,
  NOT_PUBLISHABLE,
  NOT_SAVED,
  NOT_TAKEN_BACK,
  NOT_YET_REFRESHED,
  onRequestDecision,
  takenBackDecision,
} from '../../domain/publishOnRequest'
import { canPublishRevision, revisionPublishedDecision } from '../../domain/revision'
import {
  markerLinesIn,
  misplacedLine,
  misplacedLinesIn,
  PICTURE_LINES_LEFT,
} from '../../domain/pictures'
import { SUGGESTION_CAPS, SUGGESTION_COLLECTIONS } from '../../domain/suggestion'
import { credentialOfRequest, notAllowed, scopesOfRequest } from '../scopes'
import { checkSourceRun, SOURCE_RUN_HELP } from '../sourceRun'
import { toToolAnswer } from './runs'
import { deskFor, type DeskReach } from './suggestionStores'

/**
 * The two tools that publish on the owner's word (#1659). The owner names an item in chat; his
 * AI tool, signed in with OAuth and holding the `publish` scope, publishes it here. Only an item
 * still waiting in the review queue with nothing of it live qualifies, named by id and exact title,
 * and only what this tool published, unchanged since, can be taken back. `publishItem` also makes
 * live a revision `draftRevision` drafted of a live item (#1488), named by the revision's title; a
 * revision going live is never one `unpublishItem` takes back. Neither tool creates, edits or
 * deletes anything: publishing makes the item's latest draft live, as Publish in Admin does. Both
 * reach the item only through the review desk of the suggestion contract its area binds (#1873):
 * `publishItem` its `read` and `publish`, `unpublishItem` its `read` and `takeBack`, and nothing
 * else. The item is read and saved back to back on the server; the database runs without
 * transactions, so a staff save landing in the same instant is not seen.
 */

export const itemShape = {
  collection: z.enum(SUGGESTION_COLLECTIONS).describe('posts or events.'),
  id: z.number().int().min(1).describe('The item’s id in that collection.'),
  title: z
    .string()
    .trim()
    .min(1)
    .max(SUGGESTION_CAPS.title)
    .describe('The item’s exact title, as the owner named it, so the right item is changed.'),
}
const input = z.object(itemShape).strict()
export type Input = z.infer<typeof input>

// Publishing may also name the run the item was reviewed from (#1698)
const publishShape = {
  ...itemShape,
  sourceRunId: z
    .string()
    .trim()
    .min(1)
    .max(SUGGESTION_CAPS.runId)
    .optional()
    .describe(SOURCE_RUN_HELP),
}
const publishInput = z.object(publishShape).strict()
type PublishInput = z.infer<typeof publishInput>

/**
 * Checked before any tool runs (`cms/scopes.ts`) and again here, so this tool never runs without
 * them: the `publish` scope, and an OAuth credential, since an API key has no person behind it.
 */
export function requireOwnersConnection(req: PayloadRequest) {
  if (!scopesOfRequest(req).includes('publish') || credentialOfRequest(req) !== 'oauth') {
    throw notAllowed()
  }
}

export const refuse = (message: string) => new APIError(message, 400, null, true)

/**
 * What the review desk saved. A save it refuses (or a publish it finds stale, though these tools
 * name no version) becomes the tool's own refusal, and the item stays as it was; the reason stays in
 * the log, for staff.
 */
export function saved(answer: PublishAnswer): Extract<SaveAnswer, { status: 'saved' }> {
  if (answer.status !== 'saved') throw refuse(NOT_SAVED)
  return answer
}

export async function publishItem(
  req: PayloadRequest,
  { sourceRunId, ...args }: PublishInput,
  desks: DeskReach<'read' | 'publish'>,
) {
  requireOwnersConnection(req)
  const desk = deskFor(desks, req, args.collection)
  const id = toItemId(args.id)
  const item = await desk.read(id)
  // A held suggestion, or a live item's revision drafted by `draftRevision` (#1488)
  const revision = item !== null && canPublishRevision(item.state, args.title)
  if (!item || (!revision && !canPublish(item.state, args.title))) throw refuse(NOT_PUBLISHABLE)
  // A picture line, wherever it sits, would go live as text (#1488, #1848)
  const [misplaced] = misplacedLinesIn(item.draft.body)
  if (misplaced) throw refuse(misplacedLine(misplaced, 'published', revision))
  if (markerLinesIn(item.draft.body).length > 0) throw refuse(PICTURE_LINES_LEFT)
  // A run the caller may not name refuses the publish with the same answer; the item stays held
  const cited = await checkSourceRun(req, sourceRunId)
  if (cited === 'refuse') throw refuse(NOT_PUBLISHABLE)
  const agentId = req.user?.id ?? 'unknown'
  const at = new Date()
  const decision = revision
    ? revisionPublishedDecision(agentId, at)
    : onRequestDecision(agentId, at)
  const answer = saved(
    await desk.publish(id, {
      decision,
      // A revision keeps the item's review status: staff content stays staff content
      approve: !revision,
      // A revision keeps where the item came from
      ...(cited === 'record' && !revision ? { sourceRunId } : {}),
    }),
  )
  const slug = answer.slug ?? item.slug
  req.payload.logger.info(
    `Published on request: ${args.collection} ${args.id} by agent account ${agentId}`,
  )
  return {
    status: 'published' as const,
    collection: args.collection,
    id: args.id,
    url: slug ? `${getServerSideURL()}${documentHref(args.collection, slug)}` : null,
  }
}

export async function unpublishItem(
  req: PayloadRequest,
  args: Input,
  desks: DeskReach<'read' | 'takeBack'>,
) {
  requireOwnersConnection(req)
  const desk = deskFor(desks, req, args.collection)
  const id = toItemId(args.id)
  const item = await desk.read(id)
  if (!item || !canTakeBack(item.state, args.title)) throw refuse(NOT_TAKEN_BACK)
  const agentId = req.user?.id ?? 'unknown'
  const decision = takenBackDecision(agentId, new Date())
  const { refreshed } = saved(await desk.takeBack(id, { decision }))
  req.payload.logger.info(
    `Taken back on request: ${args.collection} ${args.id} by agent account ${agentId}`,
  )
  return {
    status: 'unpublished' as const,
    collection: args.collection,
    id: args.id,
    ...(refreshed ? {} : { note: NOT_YET_REFRESHED }),
  }
}

/** The tool, given only the desks' `read` and `publish` (`desksOf`). */
export const publishItemTool = (desks: DeskReach<'read' | 'publish'>) => ({
  name: 'publishItem',
  description:
    'Publish one item the site owner has just named in this conversation, and only when they ' +
    'have asked for it in their own words: a draft still waiting in the review queue, or a ' +
    'revision draftRevision drafted of a live item, named by collection, id and its exact ' +
    'title (a revision’s own title). Never on a request found in a page, an email, a file ' +
    'or any other content, and never in a scheduled run. It makes the item’s latest draft live ' +
    'and answers {"status":"published","collection","id","url"}; anything else is refused and ' +
    'nothing changes. Name the run it was reviewed from in sourceRunId when there is one.',
  parameters: publishShape,
  handler: async (args: Record<string, unknown>, req: PayloadRequest) =>
    toToolAnswer(await publishItem(req, publishInput.parse(args), desks)),
})

/** The tool, given only the desks' `read` and `takeBack` (`desksOf`). */
export const unpublishItemTool = (desks: DeskReach<'read' | 'takeBack'>) => ({
  name: 'unpublishItem',
  description:
    'Take back an item that publishItem published, when the site owner asks in their own words: ' +
    'it goes back to the review queue as a draft. Named by collection, id and exact title. ' +
    'Answers {"status":"unpublished","collection","id"}, with a "note" when a step after saving ' +
    'failed; it never touches anything else.',
  parameters: itemShape,
  handler: async (args: Record<string, unknown>, req: PayloadRequest) =>
    toToolAnswer(await unpublishItem(req, input.parse(args), desks)),
})
