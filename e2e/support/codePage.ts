import type { RequiredDataFromCollectionSlug } from 'payload'

import { block, heading, p, root } from '../../src/endpoints/seed/helpers/lexical'
import { CODE_POST_SLUG } from './alignmentSlug'

/**
 * A post with one code block and text above and below it (#2038), so the browser test sees the
 * highlighter fetched on the page that shows a code block, and the text under it stay put while
 * the highlighter arrives.
 */
export const codePost = (authorId: number): RequiredDataFromCollectionSlug<'posts'> => ({
  authors: [authorId],
  slug: CODE_POST_SLUG,
  title: 'Code check',
  _status: 'published',
  publishedAt: new Date().toISOString(),
  content: root([
    heading('h2', 'A sample of code'),
    p('Some text above the code.'),
    block('code-1', {
      blockType: 'code',
      language: 'typescript',
      code: 'const greeting = "Hello, neighbor"\n\nconsole.log(greeting)',
    }),
    p('Some text under the code.'),
  ]),
})
