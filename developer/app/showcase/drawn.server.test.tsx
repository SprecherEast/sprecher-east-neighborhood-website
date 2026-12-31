// What a page of the showcase is built with (#1534), in the server's renderer.
import React from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { pageExample } from './pageExample'

describe('an example on a page', () => {
  it.each([
    ['server', 'Badge.examples.tsx', 'Default', 'Parks'],
    ['client', 'Badge.examples.client.tsx', 'Pressable', 'What this means'],
  ] as const)(
    'is in the built page when it is a %s one, so nothing grows after a link landed',
    async (kind, file, name, text) => {
      const example = await pageExample({ file: `src/platform/ui/${file}`, name, kind })
      // This throws for an example that waits for its code: while it waited, nothing on the page would answer
      const html = renderToString(<div>{example}</div>)
      expect(html).toContain(text)
      // A boundary would let the server send a stand-in first, and the example at the end of the page
      expect(html).not.toContain('<!--$')
    },
  )
})
