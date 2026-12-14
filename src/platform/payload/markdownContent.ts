import {
  convertLexicalToMarkdown,
  convertMarkdownToLexical,
  editorConfigFactory,
} from '@payloadcms/richtext-lexical'
import { format } from 'node:util'
import { APIError, type Payload, type RichTextField } from 'payload'

import type { BodyProblems, RichTextValue } from '@/platform/lib'
import {
  collectTagRefusals,
  refusedTagOf,
  unreadTags,
} from '@/platform/richtext/editorial/editorialTag'
import {
  countNodes,
  lexicalRoot,
  type LexicalNode,
  nodesWithin,
  toEditorState,
} from '@/platform/richtext/lexicalTree'

import { toRichTextValue } from './richTextValue'

/*
 * Markdown and the rich text of an event or a post (#1871, #2041): the one place a suggested body
 * is read from Markdown or written back to it, both with Payload's own converters and the editor
 * config of the collection's own `content` field, so each block's tag (a chart, fact tabs and
 * their timelines, section tabs) goes both ways. What is wrong with a body read comes back as
 * data, for the caller to word; nothing is thrown for a body that can't be read.
 */

type Collection = 'posts' | 'events'

/** The editor config of the collection's rich-text `content` field. */
function contentEditorConfig(payload: Payload, collection: Collection) {
  const field = payload.collections[collection].config.flattenedFields.find(
    (f): f is RichTextField => f.name === 'content' && f.type === 'richText',
  )
  if (!field) throw new APIError(`${collection} has no content field`, 500)
  return editorConfigFactory.fromField({ field })
}

/** The converted document, in the editor's own nodes. */
export type MarkdownContent =
  | { ok: true; value: ReturnType<typeof convertMarkdownToLexical> }
  | { ok: false; problems: BodyProblems }

/** The collection's rich-text `content`, from Markdown, or what was wrong with the Markdown. */
export function readMarkdownContent(
  payload: Payload,
  collection: Collection,
  markdown: string,
): MarkdownContent {
  const editorConfig = contentEditorConfig(payload, collection)
  // A malformed <Chart>, <FactTabs> or <SectionTabs> tag is refused with its reasons
  const { value, refusals } = collectTagRefusals(() =>
    convertMarkdownToLexical({ editorConfig, markdown }),
  )
  // A tag Payload can't find the end of is dropped with the whole body, and nothing says so
  const unread = unreadTags(markdown, value, refusals).map(({ name, count }) => ({
    tag: name,
    count,
  }))
  if (refusals.length === 0 && unread.length === 0) return { ok: true, value }
  return {
    ok: false,
    problems: {
      refused: refusals.map((reason) => ({ tag: refusedTagOf(reason), reason })),
      unread,
    },
  }
}

/**
 * The nodes a body's Markdown must keep, counted in the body and in the Markdown read back: a
 * block with no Markdown form is written as words or dropped, and a link, upload or relationship
 * the converter can't write is left out or loses its address.
 */
const KEPT: readonly ((node: LexicalNode) => boolean)[] = [
  ({ type }) => type === 'block' || type === 'inlineBlock',
  ({ type }) => type === 'link' || type === 'autolink',
  ({ type }) => type === 'upload',
  ({ type }) => type === 'relationship',
]
const keptIn = (value: RichTextValue) => {
  const root = lexicalRoot(value)
  return KEPT.map((matches) => (root ? countNodes(root, matches, nodesWithin) : 0))
}

/**
 * A link written with no address, `[text]()`; an upload's placeholder `![media:1]()` is not one.
 * Only a quick first check: such a link doesn't read back as one, so the count check refuses it too.
 */
const LINK_WITHOUT_ADDRESS = /(?<!!)\[[^\]]*\]\(\s*\)/

/**
 * What `run` logs while it runs. Payload's converter logs a node it can't parse (a type the editor
 * doesn't have) and an internal link it writes with no address, and carries on with what is left;
 * it is synchronous, so the console is watched only while it converts.
 */
function logsOf<T>(run: () => T): { value: T; logged: string[] } {
  const { warn, error } = console
  const logged: string[] = []
  // Written as the console would, so an error keeps its stack for the log
  const keep = (...args: unknown[]) => {
    logged.push(format(...args))
  }
  console.warn = keep
  console.error = keep
  try {
    return { value: run(), logged }
  } finally {
    console.warn = warn
    console.error = error
  }
}

/**
 * The collection's rich-text `content` as Markdown, in the tags `readMarkdownContent` reads back.
 * Payload writes a block with no Markdown form as the words "Block Field", drops one whose tag
 * can't be written, writes an internal link with no address and leaves out a node it can't parse,
 * so nothing is handed on missing part of what the page shows: a conversion that reports a problem
 * or writes a link with no address throws, and so does Markdown that doesn't read back with every
 * block, link, upload and relationship.
 */
export function writeMarkdownContent(
  payload: Payload,
  collection: Collection,
  body: RichTextValue,
): string {
  const { value: markdown, logged } = logsOf(() =>
    convertLexicalToMarkdown({
      data: toEditorState(body),
      editorConfig: contentEditorConfig(payload, collection),
    }),
  )
  const back = readMarkdownContent(payload, collection, markdown)
  const kept = keptIn(body)
  const whole =
    logged.length === 0 &&
    !LINK_WITHOUT_ADDRESS.test(markdown) &&
    back.ok &&
    keptIn(toRichTextValue(back.value)).every((count, kind) => count === kept[kind])
  if (!whole) {
    if (logged.length > 0) payload.logger.warn({ logged }, `${collection} body not converted whole`)
    throw new APIError(`${collection} body has a part with no Markdown form`, 500)
  }
  return markdown
}
