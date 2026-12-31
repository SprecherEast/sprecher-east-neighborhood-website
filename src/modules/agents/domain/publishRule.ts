import {
  ALWAYS_HELD_SOURCES,
  SAFETY_DEFINITION,
  type SourceLocation,
  TRUSTED_SOURCES,
} from './publishRule.generated'
import { REVIEW_FLAGS, SUGGESTION_CAPS } from './suggestion'

/**
 * The publish rule (#1502): when a new event or post an AI agent suggested may be published instead
 * of waiting as a draft. The server decides; the caller only proposes. Every condition must hold,
 * and each one that does not is named, in fixed words, never the item's own. Pure, so its callers
 * and its tests share one copy. Filing a suggestion never applies it (#2040, decision 0029): only
 * the site's publisher does, once a separate review exists (#1976).
 *
 * The rule reads no item text for words. It reads the caller's structured judgment (made against
 * `intelligence/safety.yaml`'s meaning and its routine definition, #1658), the source, the
 * categories, the client's scopes and the site-wide switch. Anything missing or unreadable is a
 * draft.
 */

/** What a judgment may say. Only `routine` can publish. */
export const VERDICTS = ['routine', 'safety', 'uncertain'] as const
export type Verdict = (typeof VERDICTS)[number]

/**
 * The topics the brand voice says a second person re-checks (money and taxes, politics and city
 * decisions): an item the caller marks with one is never routine.
 */
export const SENSITIVE_TOPICS = ['money', 'politics'] as const

/** Size caps on the judgment, like every other argument. */
export const JUDGMENT_CAPS = { reason: 500, stage: 40, stages: 5 } as const

export type Judgment = {
  verdict: Verdict
  reason: string
  definition: number
  stages: { stage: string; verdict: Verdict; reason: string }[]
  topics: (typeof SENSITIVE_TOPICS)[number][]
  flags: (typeof REVIEW_FLAGS)[number][]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max

const isOneOf = <T extends string>(options: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (options as readonly string[]).includes(value)

const hasOnly = (record: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(record).every((key) => keys.includes(key))

const listOf = <T extends string>(options: readonly T[], value: unknown, max: number) =>
  Array.isArray(value) &&
  value.length <= max &&
  new Set(value).size === value.length &&
  value.every((item) => isOneOf(options, item))

function isStage(value: unknown): value is Judgment['stages'][number] {
  return (
    isRecord(value) &&
    hasOnly(value, ['stage', 'verdict', 'reason']) &&
    isText(value.stage, JUDGMENT_CAPS.stage) &&
    isOneOf(VERDICTS, value.verdict) &&
    isText(value.reason, JUDGMENT_CAPS.reason)
  )
}

/**
 * The judgment, when it is complete and in the expected shape; otherwise null, which the rule
 * reads as "unreadable". Every field is required, nothing else is allowed.
 */
export function readJudgment(value: unknown): Judgment | null {
  if (!isRecord(value)) return null
  const keys = ['verdict', 'reason', 'definition', 'stages', 'topics', 'flags']
  if (!hasOnly(value, keys)) return null
  const { verdict, reason, definition, stages, topics, flags } = value
  const complete =
    isOneOf(VERDICTS, verdict) &&
    isText(reason, JUDGMENT_CAPS.reason) &&
    Number.isInteger(definition) &&
    Array.isArray(stages) &&
    stages.length >= 1 &&
    stages.length <= JUDGMENT_CAPS.stages &&
    stages.every(isStage) &&
    listOf(SENSITIVE_TOPICS, topics, SENSITIVE_TOPICS.length) &&
    listOf(REVIEW_FLAGS, flags, SUGGESTION_CAPS.flags)
  return complete ? (value as Judgment) : null
}

/** What the rule decides on: facts the server knows, and the caller's proposal. */
export type PublishFacts = {
  /** The scopes the client's credential holds on this request, read by the server. */
  scopes: readonly string[]
  /** The site-wide switch for direct publishing (Admin, Agents, Publish rule). */
  switchOn: boolean
  /** True only for an item that is not already stored; nothing existing is ever changed here. */
  isNew: boolean
  collection: string
  /** The item's category slugs, and the ones an admin listed for direct publishing. */
  categories: readonly string[]
  allowedCategories: readonly string[]
  sourceName: unknown
  sourceUrl: unknown
  externalId: unknown
  /** The caller's structured judgment, as sent: read here, never trusted for its shape. */
  judgment: unknown
}

export type PublishDecision = { publish: boolean; reasons: string[] }

/** Why a draft: the fixed phrases the decision records. */
export const HOLD = {
  scope: 'the client does not hold the publish scope',
  switchOff: 'direct publishing is switched off',
  notNew: 'it is not a new item',
  kind: 'it is not an event or a post',
  category: 'a category is not on the direct-publishing list',
  source: 'its source name or link is missing',
  alwaysHeld: 'its source is always held for a person',
  untrusted: 'its source is not an official source in the registry',
  offSite: 'its link is not where its source publishes',
  unreadable: 'the judgment is missing or unreadable',
  definition: 'the judgment was not made against the current safety definition',
  notRoutine: 'the judgment is not routine',
  stage: 'a stage did not judge it routine',
  topic: 'it is marked as a sensitive topic',
  flag: 'it carries a review flag',
  sourceRun: 'the run it names as its source is unknown or not the caller’s to name',
  filed: 'it was filed for review, and filing never publishes',
} as const

/**
 * The reasons that say what the judgment found, of the publish rule's; the rest are the item's kind
 * and source. The scout's report never names one (#1977): it reads that it was not cleared.
 */
export const JUDGMENT_HOLDS: ReadonlySet<string> = new Set([
  HOLD.unreadable,
  HOLD.definition,
  HOLD.notRoutine,
  HOLD.stage,
  HOLD.topic,
  HOLD.flag,
])

const PUBLISHABLE = ['events', 'posts']

/** The source id of an `externalId` (`<source>:<its own id>`), or null. */
const sourceIdOf = (externalId: unknown): string | null => {
  if (typeof externalId !== 'string') return null
  const colon = externalId.indexOf(':')
  return colon > 0 ? externalId.slice(0, colon) : null
}

/** A link as the rule compares it with a source's locations. */
type Link = SourceLocation & { plain: boolean }

/**
 * A dot segment, a backslash, a `;` (a server may drop what follows it, so `..;` climbs a level)
 * or an encoding left after one decoding.
 */
const AMBIGUOUS_PATH = /[%;\\]|\/\.\.?(\/|$)/

/**
 * Where a link points: its host without `www.` and its path, decoded and lowercase, or null when it
 * is not a web address. It is `plain` when it is `https:` with no user name, password or port and
 * its decoded path has nothing `AMBIGUOUS_PATH` finds. A link that is not could lead somewhere else
 * once the site reads it, so it is never within a trusted source's location, and its path is
 * resolved again, without what follows each `;`, so an always-held location can't hide behind it.
 */
function linkOf(url: unknown): Link | null {
  if (typeof url !== 'string') return null
  try {
    const { protocol, username, password, hostname, port, pathname } = new URL(url)
    if (protocol !== 'https:' && protocol !== 'http:') return null
    const decoded = decodeURIComponent(pathname)
    const bare = protocol === 'https:' && username === '' && password === '' && port === ''
    const plain = bare && !AMBIGUOUS_PATH.test(decoded)
    const resolved = decoded.replaceAll('\\', '/').replace(/;[^/]*/g, '')
    const path = plain ? decoded : new URL(resolved, 'https://x.invalid').pathname
    return { host: hostname.replace(/^www\./, '').toLowerCase(), path: path.toLowerCase(), plain }
  } catch {
    return null
  }
}

/** Under an always-held location: any path that starts with it, so near misses are held too. */
const startsAt = (link: Link, place: SourceLocation) =>
  link.host === place.host && link.path.startsWith(place.path)

/** Within a trusted source's location: that path itself or a path below it. */
const isWithin = (link: Link, place: SourceLocation) =>
  link.plain &&
  link.host === place.host &&
  (place.path === '/' || link.path === place.path || link.path.startsWith(`${place.path}/`))

/**
 * The source conditions. An always-held source is held by its id, and every link at one of its
 * locations is held whatever source the item names, since sources share hosts (the police reports
 * sit on the City's site). A trusted source's link must be within that source's own locations.
 */
function sourceHolds(facts: PublishFacts): string[] {
  const link = linkOf(facts.sourceUrl)
  if (!isText(facts.sourceName, SUGGESTION_CAPS.sourceName) || link === null) return [HOLD.source]
  const id = sourceIdOf(facts.externalId)
  const held = ALWAYS_HELD_SOURCES.some(
    (source) => source.id === id || source.locations.some((place) => startsAt(link, place)),
  )
  if (id === null || held) return [HOLD.alwaysHeld]
  const trusted = TRUSTED_SOURCES.find((source) => source.id === id)
  if (!trusted) return [HOLD.untrusted]
  return trusted.locations.some((place) => isWithin(link, place)) ? [] : [HOLD.offSite]
}

function judgmentHolds(value: unknown): string[] {
  const judgment = readJudgment(value)
  if (!judgment) return [HOLD.unreadable]
  const why: string[] = []
  if (judgment.definition !== SAFETY_DEFINITION.version) why.push(HOLD.definition)
  if (judgment.verdict !== 'routine') why.push(HOLD.notRoutine)
  if (judgment.stages.some((stage) => stage.verdict !== 'routine')) why.push(HOLD.stage)
  if (judgment.topics.length > 0) why.push(HOLD.topic)
  if (judgment.flags.length > 0) why.push(HOLD.flag)
  return why
}

/** Whether an item has categories and every one is on the list an admin keeps for publishing. */
export function categoriesAllowed(
  categories: readonly string[],
  allowedCategories: readonly string[],
): boolean {
  const allowed = new Set(allowedCategories)
  return categories.length > 0 && categories.every((slug) => allowed.has(slug))
}

/**
 * Whether the item may be published now, and every reason it may not. It publishes only when no
 * reason is left; anything this function cannot read counts against it.
 */
export function decidePublish(facts: PublishFacts): PublishDecision {
  const reasons: string[] = []
  if (!facts.scopes.includes('publish')) reasons.push(HOLD.scope)
  if (facts.switchOn !== true) reasons.push(HOLD.switchOff)
  if (facts.isNew !== true) reasons.push(HOLD.notNew)
  if (!PUBLISHABLE.includes(facts.collection)) reasons.push(HOLD.kind)
  if (!categoriesAllowed(facts.categories, facts.allowedCategories)) reasons.push(HOLD.category)
  reasons.push(...sourceHolds(facts), ...judgmentHolds(facts.judgment))
  return { publish: reasons.length === 0, reasons }
}

/** The decision as the item records it, for staff and the audit record. */
export function describeDecision(decision: PublishDecision): string {
  return decision.publish
    ? 'Published by the publish rule: every condition held.'
    : `Kept as a draft by the publish rule: ${decision.reasons.join('; ')}.`
}
