import { z } from 'zod'

import { AUDIENCES, type Audience } from '@/platform/lib'

import {
  CATEGORY_SLUG,
  CONTENT_HASH,
  DATE_TIME,
  EXTERNAL_ID,
  HTTP_URL,
  REVIEW_FLAGS,
  REVIEW_ITEM_KINDS,
  type ReviewItemKind,
  SUGGESTION_CAPS as CAPS,
  SUGGESTION_COLLECTIONS,
} from '../../domain/suggestion'

/**
 * The arguments of the agents' two MCP tools (#336), as `intelligence/schemas/suggestion.schema.json`
 * and `report.schema.json` define them (#344), with a size cap on every one. The MCP server checks
 * them before the handler runs; the handler parses them again, with the cross-field rules.
 */

/** What the tools that take `sourceRunId` tell the calling AI about naming the run (#1698). */
export const SOURCE_RUN_HELP =
  'Optional. The runId of the run whose report this item was reviewed from, such as a scheduled ' +
  'scout run: your own run, or any run when your client may read every agent’s runs. The site ' +
  'keeps that run while the item is published.'

export const text = (max: number) => z.string().trim().min(1).max(max)
const optional = <T extends z.ZodType>(schema: T) => schema.nullable().optional()
export const webAddress = z.string().max(CAPS.sourceUrl).regex(HTTP_URL)
export const dateTime = z.string().regex(DATE_TIME)
const externalId = z.string().max(CAPS.externalId).regex(EXTERNAL_ID)
const values = <T extends string>(options: readonly { value: T }[]) =>
  options.map((option) => option.value) as [T, ...T[]]
const unique = <T>(items: T[]) => new Set(items).size === items.length
const isSet = (value: unknown) => value !== null && value !== undefined
/**
 * A post's last current day (#1817), or `null` for none: from the next day the post is Past news.
 * Zod's calendar date refuses a day that doesn't exist (Feb 31), which a plain pattern lets through.
 */
export const lastCurrentDay = optional(z.iso.date())
/** The refusal of a last current day on anything but a post, wherever a tool takes one. */
export const ONLY_A_POST_HAS_A_LAST_DAY = 'Only a post has activeUntil'
const runId = text(CAPS.runId).describe('The runId of your current run in agent-runs.')

export const submitSuggestionShape = {
  collection: z.enum(SUGGESTION_COLLECTIONS).describe('Where it goes: an event or a news post.'),
  title: text(CAPS.title),
  bodyMarkdown: text(CAPS.bodyMarkdown).describe(
    'The full text, in Markdown. A <Chart … /> tag adds a chart; a malformed one is refused with the reason.',
  ),
  summary: text(CAPS.cardSummary).describe(
    'The card text: one or two plain sentences, no Markdown or links.',
  ),
  categories: z
    .array(z.string().max(CAPS.categorySlug).regex(CATEGORY_SLUG))
    .min(1)
    .max(CAPS.categories)
    .refine(unique, 'Each category once')
    .describe('One or two category slugs from the categories find, most specific first.'),
  startsAt: optional(dateTime).describe('Events: required, a date-time with a zone.'),
  endsAt: optional(dateTime),
  allDay: optional(z.boolean()),
  venue: optional(text(CAPS.venue)),
  address: optional(text(CAPS.address)),
  activeUntil: lastCurrentDay.describe(
    'Posts only, optional: the last day, YYYY-MM-DD, the post is current news.',
  ),
  sourceName: text(CAPS.sourceName),
  sourceUrl: webAddress,
  externalId: externalId.describe('The source id, a colon, the source’s own id.'),
  contentHash: z.string().regex(CONTENT_HASH).describe('sha256 of the item, lowercase hex.'),
  audience: z
    .array(z.enum(values<Audience>(AUDIENCES)))
    .max(AUDIENCES.length)
    .refine(unique, 'Each audience once'),
  runId,
  // Checked by the server before it is recorded (#1698, `checkSourceRun` in `application/runs/`)
  sourceRunId: optional(text(CAPS.runId)).describe(SOURCE_RUN_HELP),
  // Accepted and never read (#2040): filing never publishes, so a caller that still sends a
  // judgment (#1502) gets the same draft and answer, and none is an error to retry in other words
  judgment: z
    .unknown()
    .optional()
    .describe(
      'Optional, accepted and not used: filing never publishes, so the item is stored as a draft ' +
        'for review with the same answer, whatever this says. The site publishes a suggestion only ' +
        'after a separate review.',
    ),
}

const evidence = z.object({
  url: webAddress,
  says: text(CAPS.evidenceSays),
  retrievedAt: dateTime,
})

export const reportItemShape = {
  runId,
  kind: z.enum(values<ReviewItemKind>(REVIEW_ITEM_KINDS)),
  targetCollection: optional(z.enum(SUGGESTION_COLLECTIONS)),
  targetId: optional(z.number().int().min(1)).describe(
    'With targetCollection: ids are per collection.',
  ),
  externalId: optional(externalId),
  summary: text(CAPS.summary).describe('What an editor should know or do, in a few sentences.'),
  evidence: z.array(evidence).max(CAPS.evidenceItems),
  flags: z.array(z.enum(REVIEW_FLAGS)).max(CAPS.flags).refine(unique, 'Each flag once'),
  sourceUrl: webAddress.nullable().describe('Null only for rejected-invalid with no source link.'),
}

export const submitSuggestionInput = z
  .object(submitSuggestionShape)
  .strict()
  .refine((s) => s.collection !== 'events' || Boolean(s.startsAt), {
    message: 'An event needs startsAt',
    path: ['startsAt'],
  })
  .refine((s) => s.collection === 'posts' || !isSet(s.activeUntil), {
    message: ONLY_A_POST_HAS_A_LAST_DAY,
    path: ['activeUntil'],
  })

export const reportItemInput = z
  .object(reportItemShape)
  .strict()
  .refine((r) => !isSet(r.targetId) || isSet(r.targetCollection), {
    message: 'targetCollection is required with targetId',
    path: ['targetCollection'],
  })
  .refine((r) => !['update', 'cancel'].includes(r.kind) || isSet(r.targetId), {
    message: 'An update or a cancellation names its targetId',
    path: ['targetId'],
  })
  .refine((r) => r.kind === 'rejected-invalid' || isSet(r.sourceUrl), {
    message: 'Only a rejected-invalid report may have no sourceUrl',
    path: ['sourceUrl'],
  })

export type SubmitSuggestionInput = z.infer<typeof submitSuggestionInput>
export type ReportItemInput = z.infer<typeof reportItemInput>
