import { z } from 'zod'

import { MEDIA_LICENSES } from '@/platform/lib/mediaLicenses'
import { block, p } from '@/platform/lib/lexicalNodes'

/**
 * Pictures on a held draft (#1671). Agents never upload a picture: they pick from the approved
 * library (`modules/agents/pictures/`), where a picture lands only through a reviewed change. The
 * first picture named is the cover, shown on the item's card and in its link preview; each other
 * one takes the place of a `[picture: name]` line in the draft's text. Pure rules;
 * `cms/tools/setPictures.ts` applies them.
 */

/** A picture's name in the library: lowercase words joined by hyphens. */
export const PICTURE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
/** A library file: a plain name in the library folder, never a path, in a format Payload sizes. */
export const PICTURE_FILE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:jpg|png|webp)$/
/** At most this many pictures on one item: a cover and a few in the text. */
export const MAX_PICTURES = 8
/** The longest name a picture may have. */
const PICTURE_NAME_MAX = 80
/** A picture's name as the library lists it and a tool takes it: the one definition both read. */
export const pictureNameField = z.string().regex(PICTURE_NAME).max(PICTURE_NAME_MAX)

const optionalLink = z
  .string()
  .regex(/^https?:\/\/[^\s]+$/)
  .max(2_048)
  .optional()

/**
 * One approved picture, with what the media library needs to show and credit it. Our own picture
 * (an illustration made for the site) carries no credit, since the site shows a credit as "Photo:
 * …"; anyone else's needs its credit and where it came from.
 */
const libraryEntry = z
  .object({
    name: pictureNameField,
    file: z.string().regex(PICTURE_FILE).max(120),
    alt: z.string().trim().min(1).max(1_000),
    credit: z.string().trim().min(1).max(200).optional(),
    license: z.enum(MEDIA_LICENSES.map((license) => license.value) as [string, ...string[]]),
    licenseUrl: optionalLink,
    sourceUrl: optionalLink,
  })
  .strict()
  .refine((picture) => picture.license === 'own' || (picture.credit && picture.sourceUrl), {
    message: 'a picture that is not our own needs its credit and source link',
  })

export type LibraryPicture = z.infer<typeof libraryEntry>

/** The manifest: every picture once, by name and by file. */
export const libraryManifest = z
  .object({ pictures: z.array(libraryEntry) })
  .strict()
  .superRefine(({ pictures }, ctx) => {
    for (const key of ['name', 'file'] as const) {
      const seen = new Set<string>()
      for (const picture of pictures) {
        if (seen.has(picture[key])) ctx.addIssue({ code: 'custom', message: `${key} listed twice` })
        seen.add(picture[key])
      }
    }
  })

/** The start of a picture block this tool placed, as its block name, so it can be taken out again. */
export const PLACED_PREFIX = 'picture: '
/** The line in a draft's text that marks where a picture goes. */
export const markerText = (name: string) => `[picture: ${name}]`
const NAME = '([a-z0-9]+(?:-[a-z0-9]+)*)'
const MARKER = new RegExp(`^\\[picture:\\s*${NAME}\\s*\\]$`)
/** A `[picture: name]` anywhere in a run of text. */
const MARKER_ANYWHERE = new RegExp(`\\[picture:\\s*${NAME}\\s*\\]`, 'g')

type Node = Record<string, unknown>
/** Whether a value is an object, as every Lexical node and group field is. */
export const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null
const childrenOf = (node: Node): unknown[] => (Array.isArray(node.children) ? node.children : [])
const isText = (node: unknown): node is Node => isNode(node) && node.type === 'text'

/** The picture a paragraph made only of the line `[picture: name]` asks for, or null. */
export function markerOf(node: unknown): string | null {
  if (!isNode(node) || node.type !== 'paragraph') return null
  const parts = childrenOf(node)
  if (parts.length === 0 || !parts.every(isText)) return null
  const line = parts.map((part) => String(part.text ?? '')).join('')
  return MARKER.exec(line.trim())?.[1] ?? null
}

/** The picture a block this tool placed shows, or null for every other node. */
export function placedOf(node: unknown): string | null {
  if (!isNode(node) || node.type !== 'block' || !isNode(node.fields)) return null
  const { blockType, blockName } = node.fields
  if (blockType !== 'mediaBlock' || typeof blockName !== 'string') return null
  const name = blockName.startsWith(PLACED_PREFIX) ? blockName.slice(PLACED_PREFIX.length) : ''
  return PICTURE_NAME.test(name) ? name : null
}

const rootChildren = (content: unknown): unknown[] =>
  isNode(content) && isNode(content.root) ? childrenOf(content.root) : []

/**
 * The pictures the text asks for, in order: each `[picture: name]` line, and each picture this
 * tool already placed there (which a new call replaces). Only lines at the top level of the text
 * count, not inside a list or a block.
 */
export const markersIn = (content: unknown): string[] =>
  rootChildren(content).flatMap((node) => markerOf(node) ?? placedOf(node) ?? [])

/** The picture names in a piece of text, in order. */
const namesIn = (value: string): string[] =>
  [...value.matchAll(MARKER_ANYWHERE)].flatMap((match) => match[1] ?? [])

/**
 * Every `[picture: name]` in a text, in order, wherever it sits, and whether a picture can take
 * its place: only a paragraph of its own at the top level can, since the editor has no picture
 * inside a list, a heading or a block, nor beside other words. Any other one is found in the
 * runs of text it sits in (text split by formatting joined again; a hard break or any other node
 * ends a run) and in every other string a node or a block's fields hold.
 */
function pictureLinesIn(content: unknown): { name: string; placeable: boolean }[] {
  const top = new Set(rootChildren(content))
  const found: { name: string; placeable: boolean }[] = []
  const misplaced = (value: string) =>
    namesIn(value).forEach((name) => found.push({ name, placeable: false }))
  const walk = (value: unknown): void => {
    if (typeof value === 'string') return misplaced(value)
    if (Array.isArray(value)) return value.forEach(walk)
    if (!isNode(value)) return
    if (isText(value)) return misplaced(String(value.text ?? ''))
    const own = top.has(value) ? markerOf(value) : null
    if (own !== null) return void found.push({ name: own, placeable: true })
    let run = ''
    for (const child of childrenOf(value)) {
      if (isText(child)) {
        run += String(child.text ?? '')
        continue
      }
      misplaced(run)
      run = ''
      walk(child)
    }
    misplaced(run)
    for (const [key, field] of Object.entries(value)) if (key !== 'children') walk(field)
  }
  if (isNode(content)) walk(content.root)
  return found
}

/** The `[picture: name]` lines still waiting for their picture, in order, wherever they sit. */
export const markerLinesIn = (content: unknown): string[] =>
  pictureLinesIn(content).map((line) => line.name)

/**
 * The `[picture: name]` lines no picture can take the place of: those beside other words, or in a
 * list, a heading or a block.
 */
export const misplacedLinesIn = (content: unknown): string[] =>
  pictureLinesIn(content).flatMap((line) => (line.placeable ? [] : line.name))

/** The media each picture this tool placed shows, by its name: what a rewritten text puts back. */
export function placedMediaIn(content: unknown): Map<string, number | string> {
  const media = new Map<string, number | string>()
  for (const node of rootChildren(content)) {
    const name = placedOf(node)
    const fields = isNode(node) && isNode(node.fields) ? node.fields : {}
    const value = isNode(fields.media) ? fields.media.id : fields.media
    if (name && (typeof value === 'number' || typeof value === 'string')) media.set(name, value)
  }
  return media
}

/**
 * The answer when an item's text still has a picture line, so it would go live showing the line.
 * `draftRevision` keeps a waiting line as a picture to keep, so taking it out is staff's step.
 */
export const PICTURE_LINES_LEFT =
  'Nothing was published: the text still has a [picture: name] line. Put its picture in place ' +
  'with setPictures first, or ask staff to take the line out in Admin.'

/** Why a picture line sitting where no picture can go stopped a call: the start of every such answer. */
export const misplacedReason = (name: string, outcome: 'changed' | 'published'): string =>
  `Nothing was ${outcome}: the ${markerText(name)} line shares its line with other words, or ` +
  "sits in a list, a heading or a block, where a picture can't go."

/**
 * The answer when a picture line sits where no picture can go, naming the step that works: on a
 * revision, `draftRevision` with the line on its own; on a suggestion, staff in Admin.
 */
export function misplacedLine(
  name: string,
  outcome: 'changed' | 'published',
  revision: boolean,
): string {
  const fix = revision
    ? 'Send the text again with draftRevision, with'
    : 'Ask staff to change the text in Admin, with'
  return (
    `${misplacedReason(name, outcome)} ${fix} the picture line ` +
    'on its own line, with a blank line before and after, then put its picture in place with ' +
    'setPictures.'
  )
}

const markerParagraph = (name: string): Node => p(markerText(name))

const pictureBlock = (name: string, mediaId: number | string, id: string): Node =>
  block(id, { blockName: `${PLACED_PREFIX}${name}`, blockType: 'mediaBlock', media: mediaId })

/**
 * The text with its pictures in place: every block this tool placed goes back to its marker line,
 * then each marker line whose picture is in `media` becomes that picture. A picture goes in once,
 * at the first line that asks for it; a later line for the same picture is taken out. With an
 * empty `media` it takes every placed picture back out, which is how the tool undoes itself.
 * Everything else in the text is kept as it is.
 */
export function placePictures(
  content: unknown,
  media: ReadonlyMap<string, number | string>,
  newId: () => string,
): unknown {
  if (!isNode(content) || !isNode(content.root)) return content
  const placedNow = new Set<string>()
  const children = childrenOf(content.root).flatMap((node) => {
    const placed = placedOf(node)
    const name = markerOf(node) ?? placed
    if (name === null) return [node]
    const mediaId = media.get(name)
    if (mediaId === undefined) return [placed === null ? node : markerParagraph(name)]
    if (placedNow.has(name)) return []
    placedNow.add(name)
    return [pictureBlock(name, mediaId, newId())]
  })
  return { ...content, root: { ...content.root, children } }
}

/** Why a list of pictures can't be put on an item, or null when it can. */
export function planProblem(
  names: readonly string[],
  library: ReadonlySet<string>,
  markers: readonly string[],
): string | null {
  const seen = new Set<string>()
  for (const name of names) {
    if (seen.has(name)) return `Nothing was changed: "${name}" is listed twice.`
    seen.add(name)
    if (!library.has(name)) {
      return `Nothing was changed: there is no picture named "${name}" in the approved library.`
    }
  }
  if (names.length === 0) return null
  const marked = new Set(markers)
  const unmarked = names.slice(1).find((name) => !marked.has(name))
  if (unmarked) {
    return (
      `Nothing was changed: the text has no ${markerText(unmarked)} line. Only the first ` +
      'picture, the cover, can go without one.'
    )
  }
  const unlisted = markers.find((name) => !seen.has(name))
  if (unlisted) {
    return `Nothing was changed: the text has a ${markerText(unlisted)} line, but "${unlisted}" is not in the list.`
  }
  return null
}

/** A list of pictures a text can take, with the names that fill one of its lines, or why it can't. */
export type PicturePlan = { inText: string[] } | { problem: string }

/**
 * Whether a list of pictures can go on a draft with this text, checked in `setPictures`' order: a
 * `[picture: name]` line where no picture can go stops any list but an empty one (which only takes
 * pictures out), worded by `misplaced` for the tool's caller; then `planProblem`. When the list can
 * go on, the names that fill a line of the text, in the list's order (the cover included where a
 * line names it).
 */
export function planPictures(
  body: unknown,
  names: readonly string[],
  library: ReadonlySet<string>,
  misplaced: (name: string) => string,
): PicturePlan {
  const [stray] = names.length > 0 ? misplacedLinesIn(body) : []
  if (stray) return { problem: misplaced(stray) }
  const markers = markersIn(body)
  const problem = planProblem(names, library, markers)
  if (problem) return { problem }
  return { inText: names.filter((name) => markers.includes(name)) }
}

/**
 * The decision recorded on an item whose pictures were set or taken out: on request by default, or
 * `how` they were set otherwise (by the agent that filed the draft, `domain/draftPictures.ts`).
 */
export function picturesDecision(
  agentId: number | string,
  at: Date,
  names: readonly string[],
  how = 'on request through the AI agent address',
): string {
  const who = `${how} (agent account ${agentId}, ${at.toISOString()})`
  if (names.length === 0) return `Pictures taken out ${who}.`
  const [cover, ...rest] = names
  const inText = rest.length > 0 ? `; in the text: ${rest.join(', ')}` : ''
  return `Pictures set ${who}: cover ${cover}${inText}.`
}

/** One answer for an item that doesn't qualify, so it never says whether an id exists. */
export const NOT_A_HELD_DRAFT =
  'Nothing was changed: no item with that id and that exact title is waiting in the review queue.'
