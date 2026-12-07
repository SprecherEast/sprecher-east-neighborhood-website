import type { RichTextValue } from '@/platform/lib'

import { lexicalRoot, withRootChildren, type LexicalNode } from './lexicalTree'

/**
 * Splits a Lexical document into its first heading and everything else, so a
 * layout can style the title and the description separately without rendering
 * the rich text twice (which would duplicate the <h1> in the DOM).
 */
export function splitHeadingFromBody(data: RichTextValue | null | undefined): {
  heading: RichTextValue | null
  body: RichTextValue | null
} {
  const children = lexicalRoot(data)?.children
  if (!data || !Array.isArray(children)) return { heading: null, body: null }

  const withChildren = (nodes: LexicalNode[]): RichTextValue | null =>
    nodes.length > 0 ? withRootChildren(data, nodes) : null

  // The title is the first heading; everything else (other headings included) is the body
  const titleIndex = children.findIndex((node) => node.type === 'heading')
  return {
    heading: withChildren(titleIndex === -1 ? [] : children.slice(titleIndex, titleIndex + 1)),
    body: withChildren(children.filter((_node, index) => index !== titleIndex)),
  }
}
