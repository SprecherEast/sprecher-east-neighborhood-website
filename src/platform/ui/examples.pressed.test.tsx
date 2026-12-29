// @vitest-environment jsdom
/**
 * The navigation and layout examples, used as a visitor would (#2169): the sweep in
 * `examples.test.tsx` draws each example but presses nothing, so what an example's words promise a
 * press or a link does is held here.
 */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as detailLayout from './DetailLayout.examples'
import * as popoverMenu from './dialogs/PopoverMenu.examples.client'
import { defaultSettings, type Example } from './example'
import * as loadMore from './LoadMore.examples.client'
import * as navMenu from './NavMenu.examples'
import * as onThisPage from './OnThisPage.examples'
import * as periodNav from './PeriodNav.examples.client'
import * as relatedLinks from './RelatedLinks.examples'
import * as routeLink from './RouteLink.examples'

vi.mock('next/link', async () => (await import('./testing/nextLinkDouble')).nextLinkDouble)

afterEach(cleanup)

const draw = (example: Example<never> | Example) =>
  render(<>{(example as Example).render(defaultSettings(example.settings) as never)}</>)

/** The fragment links in the whole document whose target is not in it */
const brokenFragments = () =>
  [...document.querySelectorAll('a[href^="#"]')]
    .map((link) => link.getAttribute('href') as string)
    .filter((href) => !document.getElementById(href.slice(1)))

const LINKING = { ...detailLayout, ...onThisPage, ...relatedLinks, ...routeLink }

describe('navigation and layout examples, used (#2169)', () => {
  it.each(Object.entries(LINKING))('%s links only to parts of itself', (_name, example) => {
    draw(example as Example)

    expect(brokenFragments()).toEqual([])
  })

  it.each(Object.entries({ ...popoverMenu, Dropdown: navMenu.Dropdown }))(
    '%s opens on a press, with links to parts of itself',
    async (_name, example) => {
      draw(example as Example)
      expect(screen.queryByRole('dialog')).toBeNull()

      await userEvent.click(screen.getByRole('button'))

      expect(screen.getByRole('dialog').querySelectorAll('a').length).toBeGreaterThan(1)
      expect(brokenFragments()).toEqual([])
    },
  )

  it('loads the rest of the list on a press, then says that is all', async () => {
    draw(loadMore.MoreToLoad)
    expect(screen.getAllByRole('listitem')).toHaveLength(3)

    await userEvent.click(screen.getByRole('link', { name: 'Load more tips' }))

    expect(screen.getAllByRole('listitem')).toHaveLength(6)
    expect(screen.getByRole('status').textContent).toBe("That's all 6 tips")
  })

  it('tries again after a failed load', async () => {
    draw(loadMore.EachStatus)

    await userEvent.click(screen.getByRole('link', { name: 'Try again' }))

    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('steps through the months and stops at the first', async () => {
    draw(periodNav.StepThroughMonths)
    const earlier = screen.getByRole('button', { name: 'Earlier month' })
    expect(earlier.getAttribute('aria-disabled')).toBe('true')

    await userEvent.click(screen.getByRole('button', { name: 'Later month' }))

    expect(screen.getByText('February')).toBeDefined()
    expect(earlier.getAttribute('aria-disabled')).toBeNull()
  })
})
