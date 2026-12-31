import {
  type CollectionBeforeChangeHook,
  type CollectionSlug,
  type Payload,
  type TypedUser,
  type Field,
  type FieldHook,
  Forbidden,
  ValidationError,
} from 'payload'

import {
  approveOnPublish,
  AUDIENCES,
  blankToNull,
  isHttpUrl,
  MODERATION_STATUSES,
  toHeldSuggestion,
} from '../lib/reviewQueue'
import { readPublishTicket } from './publishTicket'
import { hasAdminOrEditor, isAdminOrEditorFieldAccess, serverOnlyFieldAccess } from './roles'

/**
 * The review queue on events and posts (#123): where a suggestion came from, who it's for, and
 * where it is in review. Suggestions from outside staff wait here as drafts until staff publish
 * them; `externalId` and `contentHash` are unique where set, so the same item can't be stored
 * twice.
 */

const SIDEBAR = { position: 'sidebar' } as const
const blankIsNull: FieldHook = ({ value }) => blankToNull(value)
// Admin's Duplicate makes staff content: it must not copy a suggestion's status or identity
const notCopied: FieldHook = () => null

export const REVIEW_QUEUE_FIELDS: Field[] = [
  {
    name: 'moderationStatus',
    type: 'select',
    label: 'Review status',
    options: [...MODERATION_STATUSES],
    index: true,
    admin: {
      ...SIDEBAR,
      description: 'Set on suggestions from outside sources. Empty for content staff write.',
    },
    hooks: { beforeDuplicate: [notCopied] },
  },
  {
    name: 'sourceName',
    type: 'text',
    label: 'Source',
    hooks: { beforeValidate: [blankIsNull] },
    admin: { ...SIDEBAR, description: 'Who published this first, for example a city calendar.' },
  },
  {
    name: 'sourceUrl',
    type: 'text',
    label: 'Source link',
    hooks: { beforeValidate: [blankIsNull] },
    validate: (value: unknown) =>
      value === null || value === undefined || isHttpUrl(value) || 'Enter a full http(s) link.',
    admin: SIDEBAR,
  },
  {
    name: 'externalId',
    type: 'text',
    label: 'Source ID',
    unique: true,
    index: true,
    hooks: { beforeValidate: [blankIsNull], beforeDuplicate: [notCopied] },
    admin: { ...SIDEBAR, description: 'The source’s own ID; the same one can’t be stored twice.' },
  },
  {
    name: 'contentHash',
    type: 'text',
    label: 'Content fingerprint',
    unique: true,
    index: true,
    hooks: { beforeValidate: [blankIsNull], beforeDuplicate: [notCopied] },
    admin: { ...SIDEBAR, description: 'A fingerprint of the content; it can’t be stored twice.' },
  },
  {
    name: 'audience',
    type: 'select',
    hasMany: true,
    options: [...AUDIENCES],
    admin: SIDEBAR,
  },
  {
    // Set by `holdSuggestions` from the filing's ticket (#1502), and added to by the server writes
    // of the site's publisher (#1976) and of the tools that act on the owner's word (publishing,
    // pictures and revisions: #1659, #1671, #1488), never from what is sent: no API write reaches
    // it, staff's included, and field access is checked before the hook runs
    name: 'publishDecision',
    type: 'textarea',
    label: 'Publish rule',
    access: { ...serverOnlyFieldAccess, read: isAdminOrEditorFieldAccess },
    hooks: { beforeDuplicate: [notCopied] },
    admin: {
      ...SIDEBAR,
      readOnly: true,
      description:
        'How an AI agent’s draft was filed, why the site’s publisher published it after a separate review or kept it as a draft, and what the owner’s AI tool changed on his word.',
    },
  },
  {
    // Set by `holdSuggestions` from the same ticket (#1698), never from what is sent. The run
    // log keeps the run behind a published item for good, and finds it by this id
    name: 'agentRunId',
    type: 'text',
    label: 'AI agent run',
    index: true,
    access: { ...serverOnlyFieldAccess, read: isAdminOrEditorFieldAccess },
    hooks: { beforeDuplicate: [notCopied] },
    admin: {
      ...SIDEBAR,
      readOnly: true,
      description:
        'The AI agent run that suggested this item; its report is kept while it is live.',
    },
  },
  {
    // The run whose report this item was reviewed from, named by the caller that published it and
    // checked by the server first (#1698); never from what is sent through an API write
    name: 'sourceRunId',
    type: 'text',
    label: 'Reviewed from AI agent run',
    index: true,
    access: { ...serverOnlyFieldAccess, read: isAdminOrEditorFieldAccess },
    hooks: { beforeDuplicate: [notCopied] },
    admin: {
      ...SIDEBAR,
      readOnly: true,
      description:
        'The AI agent run whose report this item came from; kept while the item is live.',
    },
  },
]

/**
 * How many suggestions wait for review, as the admin list counts them: from each document's
 * latest draft (`draft: true`), since a status changed with Save Draft is stored only in the
 * version history, not on the collection row. With the user's own access.
 */
export async function countSuggestions(
  payload: Payload,
  collection: CollectionSlug,
  user: TypedUser | undefined,
): Promise<number> {
  const { totalDocs } = await payload.find({
    collection,
    draft: true,
    where: { moderationStatus: { equals: 'suggested' } },
    limit: 1,
    depth: 0,
    select: {},
    overrideAccess: false,
    user,
  })
  return totalDocs
}

/** The admin list slot that filters the list to suggestions waiting for review. */
export const SUGGESTIONS_FILTER = '@/platform/payload/admin/SuggestionsFilter'

/**
 * Holds what doesn't come from staff: a create over REST, GraphQL or MCP, or a Local API call made
 * as a non-staff user, is stored as an unpublished draft with status `suggested`, and must name
 * its source. Any other write from them is refused (collection access already refuses it; this
 * keeps it so even if access is loosened), so live content is never unpublished or changed. Our
 * own server code calling the Local API with no user (the seed) is left alone. When staff publish
 * a suggestion, it's approved.
 *
 * One exception (#1502): a create carrying a ticket the publish rule issued for this very item
 * (`publishTicket.ts`) is published when the rule allowed it, recorded as approved by the rule.
 * The ticket is set by the server, never sent, and only ever on a create; its decision, and the AI
 * agent run the item came from (#1698), are recorded on the item either way.
 */
export const holdSuggestions: CollectionBeforeChangeHook = ({
  collection,
  context,
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (hasAdminOrEditor(req.user)) return approveOnPublish(data, originalDoc)
  if (req.payloadAPI === 'local' && !req.user) return data
  if (operation !== 'create') throw new Forbidden(req.t)

  const held = toHeldSuggestion(data)
  if ('problems' in held) {
    throw new ValidationError({ collection: collection.slug, errors: held.problems, req })
  }
  const ticket = readPublishTicket(context, collection.slug, held.data)
  if (!ticket) return { ...held.data, publishDecision: null, agentRunId: null, sourceRunId: null }
  const recorded = {
    publishDecision: ticket.decision,
    agentRunId: ticket.agentRunId ?? null,
    sourceRunId: ticket.sourceRunId ?? null,
  }
  return ticket.publish
    ? { ...held.data, _status: 'published', moderationStatus: 'approved', ...recorded }
    : { ...held.data, ...recorded }
}
