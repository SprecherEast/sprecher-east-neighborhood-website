// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { PagePlaceholder, type PagePlaceholderProps } from './PagePlaceholder'
import { expectAccessible } from './testing/expectAccessible'

afterEach(cleanup)

const LAYOUTS: Record<PagePlaceholderProps['layout'], true> = { form: true, list: true }

describe('PagePlaceholder', () => {
  it('tells screen readers the page is loading, and hides the blocks from them', () => {
    render(<PagePlaceholder layout="form" />)
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('Loading')
    expect(status.querySelector('[aria-hidden="true"]')).not.toBeNull()
  })

  it('pulses only for a reader who has not asked for less motion', () => {
    const { container } = render(<PagePlaceholder layout="list" />)
    const blocks = container.querySelectorAll('.bg-muted')
    expect(blocks.length).toBeGreaterThan(0)
    blocks.forEach((block) => {
      expect(block.className).toContain('motion-safe:animate-pulse')
      expect(block.className).not.toMatch(/(^| )animate-pulse/)
    })
  })

  it('draws a narrow form and a grid of cards in their shapes', () => {
    const { container, rerender } = render(<PagePlaceholder layout="form" />)
    expect(container.querySelector('[data-page-placeholder="form"]')).not.toBeNull()
    rerender(<PagePlaceholder layout="list" />)
    expect(container.querySelector('[data-page-placeholder="list"] .grid')).not.toBeNull()
  })

  it('has no accessibility violations in either shape', async () => {
    for (const layout of Object.keys(LAYOUTS) as PagePlaceholderProps['layout'][]) {
      const { container, unmount } = render(<PagePlaceholder layout={layout} />)
      await expectAccessible(container)
      unmount()
    }
  })
})
