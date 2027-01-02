// @vitest-environment jsdom
// What a reader sees follows the brand voice (docs/guidelines/brand-voice.md): we, never I or me; AI tools,
// never a model's name; the name in full.
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import NotFound from './not-found'
import Home from './page'
import ShowcaseGroup from './showcase/[group]/page'
import { GROUPS } from './showcase/groups'
import Showcase from './showcase/page'

// The test runner gives a picture's address; the build gives its size too
vi.mock('./showcase/pictures/sprecher-east-map.jpg', () => ({
  default: { src: '/map.jpg', width: 1200, height: 900 },
}))

afterEach(cleanup)

describe.each([
  ['the home page', () => <Home />],
  ['the showcase page', () => <Showcase />],
  ...GROUPS.map(
    ({ id, title }) =>
      [
        `the showcase page of ${title}`,
        () => ShowcaseGroup({ params: Promise.resolve({ group: id }) }),
      ] as const,
  ),
  ['the 404 page', () => <NotFound />],
] as const)('%s', (_name, page) => {
  it('speaks as we, names no model, and never abbreviates the name', async () => {
    const { container } = render(await page())
    const text = container.textContent ?? ''
    expect(text).not.toMatch(/\b(I|me|my)\b/)
    expect(text).not.toMatch(/Claude|Gemini|Grok|GPT|SENA/)
  })
})
