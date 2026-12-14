import {
  convertLexicalToMarkdown,
  convertMarkdownToLexical,
  editorConfigFactory,
} from '@payloadcms/richtext-lexical'
import { APIError, type Payload, type RichTextField } from 'payload'

import type { BodyProblems, RichTextValue } from '@/platform/lib'
import {
  collectTagRefusals,
  refusedTagOf,
  unreadTags,
} from '@/platform/richtext/editorial/editorialTag'
import {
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

/** How many blocks a tree holds, those inside section tabs included. */
const blocksIn = (node: LexicalNode | undefined): number =>
  node === undefined
    ? 0
    : (node.type === 'block' || node.type === 'inlineBlock' ? 1 : 0) +
      nodesWithin(node).reduce((total, child) => total + blocksIn(child), 0)

/**
 * The collection's rich-text `content` as Markdown, in the tags `readMarkdownContent` reads back.
 * Payload writes a block with no Markdown form as the words "Block Field" and drops one whose tag
 * can't be written, so the Markdown is read back first: a body that doesn't come back whole, with
 * every block, throws rather than be handed on missing part of what the page shows.
 */
export function writeMarkdownContent(
  payload: Payload,
  collection: Collection,
  body: RichTextValue,
): string {
  const markdown = convertLexicalToMarkdown({
    data: toEditorState(body),
    editorConfig: contentEditorConfig(payload, collection),
  })
  const back = readMarkdownContent(payload, collection, markdown)
  const whole =
    back.ok && blocksIn(lexicalRoot(toRichTextValue(back.value))) === blocksIn(lexicalRoot(body))
  if (!whole) throw new APIError(`${collection} body has a part with no Markdown form`, 500)
  return markdown
}
