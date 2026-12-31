// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { PastNewsLink } from './PastNewsLink'

afterEach(cleanup)

describe('the Past news link under the News list (#1817)', () => {
  it('leads to Past news when it holds a post', async () => {
    const { container } = render(<PastNewsLink shown />)

    const link = screen.getByRole('link', { name: 'See past news' })
    expect(link.getAttribute('href')).toBe('/past-news')
    // A link on its own is a touch target: the kit's action link is 44 px tall
    expect(link.className).toContain('min-h-11')
    // It ends the list on the end-of-list line's axis, with the list footer's own gap
    expect(link.parentElement?.className).toContain('text-center')
    expect(link.parentElement?.className).toContain('mt-4')
    await expectAccessible(container)
  })

  it('draws nothing when Past news is empty', () => {
    const { container } = render(<PastNewsLink shown={false} />)

    expect(container.innerHTML).toBe('')
  })
})
