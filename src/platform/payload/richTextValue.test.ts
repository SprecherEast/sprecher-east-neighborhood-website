import { describe, expect, it } from 'vitest'

import { toRichTextValue } from './richTextValue'

describe('toRichTextValue', () => {
  it('carries a stored document as it is, for the renderer to draw', () => {
    const stored = { root: { type: 'root', children: [], version: 1 } }
    expect(toRichTextValue(stored)).toBe(stored)
  })

  it('has no document when the field is empty', () => {
    expect(toRichTextValue(null)).toBeNull()
    expect(toRichTextValue(undefined)).toBeNull()
  })
})
