/**
 * Changing a few exact words in a live item's text without rewriting it (#2208, decision 0027), a
 * price for example. The words are looked for in the text as a reader sees it: across the
 * formatting of a paragraph, in its links, and in the words a block's fields hold. They must be
 * there exactly once, in plain text of one formatting, so a call never changes a place nobody
 * meant; anything else is refused with its reason, and nothing changes.
 */

import { isNode, markerLinesIn } from './pictures'
import { isLinkNode, type Node, rewriteNodes } from './richTextWalk'

/** One piece of text to change: the words as they are now, exactly, and what they become. */
export type TextReplacement = { from: string; to: string }

/**
 * The block fields that hold words a reader sees, by name; `linkLabel` is a link's words, and any
 * other string in a block is a setting, a key or an address. `cms/tools/blockWords.test.ts` fails when
 * a block an editor can use has a text field that is on neither side.
 */
export const BLOCK_WORDS: ReadonlySet<string> = new Set([
  ...['title', 'heading', 'label', 'text', 'body', 'description', 'summary', 'definition'],
  ...['question', 'value', 'detail', 'date', 'caption', 'longCaption', 'intro', 'note'],
  ...['asOf', 'finePrint', 'unitNote', 'message', 'acceptLabel'],
  ...['breakdown', 'carriedTitle', 'differ', 'sources'],
])

/** A string the text holds: the object and field it is in, and whether it is a link's words. */
type Piece = { holder: Node; key: string; text: string; link: boolean }
/** Pieces a reader sees as one line of words. */
type Run = Piece[]

const childrenOf = (node: Node): unknown[] => (Array.isArray(node.children) ? node.children : [])
const isTextNode = (value: unknown): value is Node & { text: string } =>
  isNode(value) && value.type === 'text' && typeof value.text === 'string'

/** The runs of words in an editor node; a hard break, a block or any other node ends a run. */
function runsInNode(node: Node): Run[] {
  if (node.type === 'block' || node.type === 'inlineBlock') return runsInFields(node.fields)
  const runs: Run[] = []
  let run: Run = []
  const add = (child: unknown, link: boolean) => {
    if (isTextNode(child)) run.push({ holder: child, key: 'text', text: child.text, link })
  }
  for (const child of childrenOf(node)) {
    if (!isNode(child)) continue
    if (isTextNode(child)) add(child, false)
    else if (isLinkNode(child)) childrenOf(child).forEach((words) => add(words, true))
    else {
      runs.push(run, ...runsInNode(child))
      run = []
    }
  }
  return [...runs, run]
}

/** The runs of words in a block's fields: each field of words, and any rich text inside. */
function runsInFields(fields: unknown): Run[] {
  if (Array.isArray(fields)) return fields.flatMap(runsInFields)
  if (!isNode(fields)) return []
  if (isNode(fields.root)) return runsInNode(fields.root)
  return Object.entries(fields).flatMap(([key, value]) => {
    if (typeof value !== 'string') return runsInFields(value)
    const link = key === 'linkLabel'
    return link || BLOCK_WORDS.has(key) ? [[{ holder: fields, key, text: value, link }]] : []
  })
}

/** Where `words` start in `line`, overlapping places included. */
function placesOf(words: string, line: string): number[] {
  const places: number[] = []
  for (let at = line.indexOf(words); at >= 0; at = line.indexOf(words, at + 1)) places.push(at)
  return places
}

/** The piece of a run that holds everything from `start` to `end`, and where that is in it. */
function pieceHolding(run: Run, start: number, end: number) {
  let before = 0
  for (const piece of run) {
    if (start >= before && end <= before + piece.text.length) return { piece, at: start - before }
    before += piece.text.length
  }
  return null
}

type Edit = { piece: Piece; at: number; from: string; to: string }

/** What a reader sees as one character: a letter with its accents, a whole emoji. */
const characters = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** Every way a word or number goes on past a place in a line: what is before it, and after it. */
const GOES_ON: readonly [before: RegExp, after: RegExp][] = [
  [/[\p{L}\p{N}\p{M}]$/u, /^[\p{L}\p{N}]/u],
  // The apostrophe of can’t, on either side of it; a closing quote has no letter after it
  [/[\p{L}\p{N}\p{M}]$/u, /^['’]\p{L}/u],
  [/[\p{L}\p{N}\p{M}]['’]$/u, /^\p{L}/u],
  // The point of $5.50, on either side of it
  [/\p{N}$/u, /^[.,:]\p{N}/u],
  [/\p{N}[.,:]$/u, /^\p{N}/u],
]

/**
 * Whether a place in a line is inside a word, a number or a character, as the end of $5 is in $50
 * and the end of can is in can’t, so changing words up to there would break what is around them.
 */
function cutsAt(line: string, place: number): boolean {
  if (place === 0 || place === line.length) return false
  if (characters.segment(line).containing(place)?.index !== place) return true
  const [before, after] = [line.slice(0, place), line.slice(place)]
  return GOES_ON.some(([ends, starts]) => starts.test(after) && ends.test(before))
}

/** The one place a replacement changes, or why there is none. */
function editFor({ from, to }: TextReplacement, runs: readonly Run[]): Edit | { reason: string } {
  const found = runs.flatMap((run) => {
    const line = run.map((piece) => piece.text).join('')
    return placesOf(from, line).map((start) => ({ run, line, start, end: start + from.length }))
  })
  const [only] = found
  if (!only) {
    return { reason: 'is not in the current text exactly so, quotes and spaces included' }
  }
  if (found.length > 1) {
    return {
      reason: `is in the current text ${found.length} times: name more of the words around it`,
    }
  }
  if (cutsAt(only.line, only.start) || cutsAt(only.line, only.end)) {
    return { reason: 'is only part of a longer word or number there: name the whole of it' }
  }
  const held = pieceHolding(only.run, only.start, only.end)
  if (!held) {
    return { reason: 'runs across formatting or the edge of a link: name words on one side of it' }
  }
  if (held.piece.link) return { reason: 'is a link’s words: change them with replaceLinks' }
  return { ...held, from, to }
}

const overlaps = (a: Edit, b: Edit) =>
  a.piece.holder === b.piece.holder &&
  a.piece.key === b.piece.key &&
  a.at < b.at + b.from.length &&
  b.at < a.at + a.from.length

const refused = (position: number, reason: string) => ({
  problem: `Nothing was changed: the text in replaceText #${position + 1} ${reason}.`,
})

/**
 * The text with each piece of words changed, or why nothing is. Every replacement reads the text as
 * it was before the call, so one result is never replaced again, and two may not overlap. The
 * `[picture: name]` lines, which say where a picture goes, must come out as they were.
 */
export function replaceTextIn(
  content: unknown,
  replacements: readonly TextReplacement[],
): { content: unknown } | { problem: string } {
  const runs = isNode(content) && isNode(content.root) ? runsInNode(content.root) : []
  const edits: Edit[] = []
  for (const [i, replacement] of replacements.entries()) {
    const edit = editFor(replacement, runs)
    if ('reason' in edit) return refused(i, edit.reason)
    if (edits.some((other) => overlaps(other, edit))) {
      return refused(i, 'overlaps another one in the list')
    }
    edits.push(edit)
  }
  // From the end of each string back, so an edit never moves the place of the next one
  const ordered = [...edits].sort((a, b) => b.at - a.at)
  const changed = rewriteNodes(content, (node) =>
    ordered
      .filter(({ piece }) => piece.holder === node)
      .reduce((next, { piece: { key }, at, from, to }) => {
        const words = String(next[key])
        return { ...next, [key]: words.slice(0, at) + to + words.slice(at + from.length) }
      }, node),
  )
  if (markerLinesIn(changed).join() !== markerLinesIn(content).join())
    return { problem: PICTURE_LINE }
  return { content: changed }
}

/** Why a change that would make, break or rename a `[picture: name]` line was refused. */
export const PICTURE_LINE =
  'Nothing was changed: replaceText can’t change a [picture: name] line or add one. Use ' +
  'setPictures, or send the whole text with bodyMarkdown.'
