import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { APIError, type Payload, type RichTextField } from 'payload'

import type { BodyProblems } from '@/platform/lib'
import {
  collectTagRefusals,
  refusedTagOf,
  unreadTags,
} from '@/platform/richtext/editorial/editorialTag'

/*
 * Markdown to the rich text of an event or a post (#1871): the one place a suggested body is read,
 * with the editor config of the collection's own `content` field. What is wrong with a body comes
 * back as data, for the caller to word; nothing is thrown for a body that can't be read.
 */

/** The converted document, in the editor's own nodes. */
export type MarkdownContent =
  | { ok: true; value: ReturnType<typeof convertMarkdownToLexical> }
  | { ok: false; problems: BodyProblems }

/** The collection's rich-text `content`, from Markdown, or what was wrong with the Markdown. */
export function readMarkdownContent(
  payload: Payload,
  collection: 'posts' | 'events',
  markdown: string,
): MarkdownContent {
  const field = payload.collections[collection].config.flattenedFields.find(
    (f): f is RichTextField => f.name === 'content' && f.type === 'richText',
  )
  if (!field) throw new APIError(`${collection} has no content field`, 500)
  const editorConfig = editorConfigFactory.fromField({ field })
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
