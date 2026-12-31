// What a page of the showcase is built with (#1534), in the server's renderer.
import React from 'react'
import { prerender } from 'react-dom/static'
import { describe, expect, it } from 'vitest'

import { drawn } from './drawn'

describe('an example on a page', () => {
  it.each([
    ['server', 'Badge.examples.tsx', 'Default', 'Parks'],
    ['client', 'Badge.examples.client.tsx', 'Pressable', 'What this means'],
  ] as const)(
    'is in the built page when it is a %s one, so nothing grows after a link landed',
    async (kind, file, name, text) => {
      const example = await drawn({ file: `src/platform/ui/${file}`, name, kind })
      const { prelude } = await prerender(<div>{example}</div>)
      const html = await new Response(prelude).text()
      expect(html).toContain(text)
      // A boundary around it would let the server send a stand-in first, and the example at the end of the page
      expect(html).not.toContain('<!--$')
    },
  )
})
