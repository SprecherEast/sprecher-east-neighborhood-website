import type { RichTextValue } from '../content'
import type { BodyReading } from '../suggestions'

// A body is opaque to the core: the fake keeps the Markdown it was read from
const asBody = (markdown: string) => ({ markdown }) as unknown as RichTextValue

/** The fake's writer: the Markdown a body was read from. */
export function markdownOf(body: RichTextValue): string {
  const { markdown } = body as unknown as { markdown?: unknown }
  if (typeof markdown !== 'string') throw new Error('Not a body the fake read from Markdown')
  return markdown
}

/** The fake's reader: a `<Refused>` tag is refused with a reason, an `<Unclosed>` tag is unread. */
export function readMarkdown(markdown: string): BodyReading {
  const refused = [...markdown.matchAll(/<Refused\b/g)].map(() => ({
    tag: 'Refused',
    reason: 'This tag is not allowed.',
  }))
  const unclosed = [...markdown.matchAll(/<Unclosed\b/g)].length
  if (refused.length === 0 && unclosed === 0) return { ok: true, body: asBody(markdown) }
  return {
    ok: false,
    problems: {
      refused,
      unread: unclosed > 0 ? [{ tag: 'Unclosed', count: unclosed }] : [],
    },
  }
}
