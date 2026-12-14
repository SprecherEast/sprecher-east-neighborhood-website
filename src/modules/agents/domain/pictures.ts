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
    name: z.string().regex(PICTURE_NAME).max(80),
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
const MARKER = /^\[picture:\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s*\]$/

type Node = Record<string, unknown>
/** Whether a value is an object, as every Lexical node and group field is. */
export const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null
const childrenOf = (node: Node): unknown[] => (Array.isArray(node.children) ? node.children : [])

/** The text of a line made only of text (a paragraph, a list item, a quote, a heading), or null. */
function lineText(node: Node): string | null {
  const parts = childrenOf(node)
  if (parts.length === 0 || !parts.every((part) => isNode(part) && part.type === 'text'))
    return null
  return parts.map((part) => String((part as Node).text ?? '')).join('')
}

/** The picture a `[picture: name]` line asks for, whatever kind of line it is, or null. */
function lineMarkerOf(node: Node): string | null {
  const text = lineText(node)
  return text === null ? null : (MARKER.exec(text.trim())?.[1] ?? null)
}

/** The picture a `[picture: name]` paragraph asks for, or null. */
export function markerOf(node: unknown): string | null {
  return isNode(node) && node.type === 'paragraph' ? lineMarkerOf(node) : null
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
 * count, not inside a list or a quote.
 */
export const markersIn = (content: unknown): string[] =>
  rootChildren(content).flatMap((node) => markerOf(node) ?? placedOf(node) ?? [])

/**
 * Every `[picture: name]` line in a text, in order, wherever it sits (a list, a quote, a heading, a
 * block's own text), and whether a picture can take its place: only a paragraph of its own at the
 * top level can, since the editor has no picture inside any of those.
 */
function pictureLinesIn(content: unknown): { name: string; placeable: boolean }[] {
  const top = new Set(rootChildren(content))
  const found: { name: string; placeable: boolean }[] = []
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!isNode(value)) return
    const name = lineMarkerOf(value)
    if (name === null) return Object.values(value).forEach(walk)
    found.push({ name, placeable: top.has(value) && markerOf(value) !== null })
  }
  if (isNode(content)) walk(content.root)
  return found
}

/** The `[picture: name]` lines still waiting for their picture, in order, wherever they sit. */
export const markerLinesIn = (content: unknown): string[] =>
  pictureLinesIn(content).map((line) => line.name)

/**
 * The `[picture: name]` lines no picture can take the place of: those in a list, a quote, a heading
 * or a block.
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
    ? 'Send the text again with draftRevision, the line on its own'
    : 'Ask staff to put the line on its own in Admin'
  return (
    `Nothing was ${outcome}: the ${markerText(name)} line sits inside a list, a quote, a ` +
    `heading or a block, where a picture can't go. ${fix}, then put its picture in place with ` +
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

/** The decision recorded on an item whose pictures were set or taken out on request. */
export function picturesDecision(
  agentId: number | string,
  at: Date,
  names: readonly string[],
): string {
  const who = `on request through the AI agent address (agent account ${agentId}, ${at.toISOString()})`
  if (names.length === 0) return `Pictures taken out ${who}.`
  const [cover, ...rest] = names
  const inText = rest.length > 0 ? `; in the text: ${rest.join(', ')}` : ''
  return `Pictures set ${who}: cover ${cover}${inText}.`
}

/** One answer for an item that doesn't qualify, so it never says whether an id exists. */
export const NOT_A_HELD_DRAFT =
  'Nothing was changed: no item with that id and that exact title is waiting in the review queue.'
