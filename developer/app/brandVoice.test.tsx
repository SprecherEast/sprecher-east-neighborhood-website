// @vitest-environment jsdom
// What a reader sees follows the brand voice (docs/guidelines/brand-voice.md): we, never I or me; AI tools,
// never a model's name; the name in full.
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import NotFound from './not-found'
import Home from './page'
import { holdPreviews } from './showcase/nearScreen.testkit'
import Showcase from './showcase/page'

beforeEach(holdPreviews)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe.each([
  ['the home page', Home],
  ['the showcase page', Showcase],
  ['the 404 page', NotFound],
])('%s', (_name, Page) => {
  it('speaks as we, names no model, and never abbreviates the name', async () => {
    // The showcase reads its previews first, so its page is async and is awaited here
    const { container } = render(await Page())
    const text = container.textContent ?? ''
    expect(text).not.toMatch(/\b(I|me|my)\b/)
    expect(text).not.toMatch(/Claude|Gemini|Grok|GPT|SENA/)
  })
})
