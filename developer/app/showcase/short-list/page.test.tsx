// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import ShortListPage from './page'
import { NOT_LISTED, MAIN_GROUPS } from './shortList'

afterEach(cleanup)

describe('the short list page', () => {
  it('shows each main component with its name, its line and a sample', () => {
    render(<ShortListPage />)
    for (const { title, components } of MAIN_GROUPS) {
      const group = screen.getByRole('region', { name: title })
      for (const { name, purpose } of components) {
        const heading = within(group).getByRole('heading', { level: 3, name })
        const card = heading.closest('li') as HTMLElement
        expect(within(card).getByText(purpose)).toBeTruthy()
        expect(card.querySelector('[data-sample]')?.childElementCount, name).toBeGreaterThan(0)
      }
    }
  })

  it('ends with what is not on the list, and says nothing has changed yet', () => {
    render(<ShortListPage />)
    const last = screen.getAllByRole('region').at(-1) as HTMLElement
    for (const { title, changes } of NOT_LISTED) {
      expect(within(last).getByRole('heading', { level: 3, name: title })).toBeTruthy()
      for (const { pieces } of changes) {
        expect(within(last).getByText(pieces.join(', '))).toBeTruthy()
      }
    }
    expect(screen.getByText(/nothing has changed yet/i)).toBeTruthy()
  })

  it('opens with the true counts', () => {
    render(<ShortListPage />)
    const inside = MAIN_GROUPS.flatMap(({ components }) =>
      components.flatMap(({ pieces }) => [...pieces]),
    ).length
    const others = NOT_LISTED.flatMap(({ changes }) =>
      changes.flatMap(({ pieces }) => [...pieces]),
    ).length
    const opening = screen.getByText(/^The kit has/).textContent
    expect(opening).toContain(`The kit has ${inside + others} pieces. ${inside} sit inside`)
    expect(opening).toContain(`the other ${others} are at the end`)
  })

  it('has one h1, keeps the samples out of the tab order, and passes axe', async () => {
    const { container } = render(<ShortListPage />)
    expect(container.querySelectorAll('h1:not([data-sample] h1)')).toHaveLength(1)
    for (const sample of container.querySelectorAll('[data-sample]')) {
      expect(sample.hasAttribute('inert')).toBe(true)
    }
    await expectAccessible(container)
  })

  it('speaks as we, and names no model', () => {
    const text = render(<ShortListPage />).container.textContent ?? ''
    expect(text).not.toMatch(/\b(I|me|my)\b/)
    expect(text).not.toMatch(/Claude|Gemini|Grok|GPT|SENA/)
  })
})
