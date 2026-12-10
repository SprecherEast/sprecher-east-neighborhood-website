// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { DateBadge } from './DateBadge'
import { expectAccessible } from './testing/expectAccessible'

afterEach(cleanup)

// Noon UTC, as the admin saves a day: the 3rd in the site's time zone
const DAY = '2026-03-03T12:00:00.000Z'

const badgeOf = (container: HTMLElement) => container.firstElementChild as HTMLElement
const classesOf = (element: HTMLElement) => element.className.split(' ')

describe('DateBadge (#1829)', () => {
  it('shows the month over the day, as decoration the date in words already says', async () => {
    const { container } = render(
      <main>
        <p>Tuesday, March 3</p>
        <DateBadge date={DAY} />
      </main>,
    )
    const badge = container.querySelector('main > div') as HTMLElement

    expect(badge.getAttribute('aria-hidden')).toBe('true')
    expect(badge.textContent).toBe('Mar3')
    const [month, day] = Array.from(badge.children) as HTMLElement[]
    expect(month.textContent).toBe('Mar')
    expect(day.textContent).toBe('3')
    await expectAccessible(container)
  })

  it('has the compact card’s size by default and the card picture’s size at lg', () => {
    const small = classesOf(badgeOf(render(<DateBadge date={DAY} />).container))
    cleanup()
    const large = classesOf(badgeOf(render(<DateBadge date={DAY} size="lg" />).container))

    expect(small).toContain('size-[3.5em]')
    expect(large).toContain('size-[4em]')
  })

  it('rounds its corners with the theme’s radius, as the card’s badge did', () => {
    const small = classesOf(badgeOf(render(<DateBadge date={DAY} />).container))
    cleanup()
    const large = classesOf(badgeOf(render(<DateBadge date={DAY} size="lg" />).container))

    expect(small).toContain('rounded-lg')
    expect(large).toContain('rounded-xl')
  })

  it('sits in the flow on a plain tile at the type’s own size, beside a title', () => {
    const classes = classesOf(badgeOf(render(<DateBadge date={DAY} />).container))

    expect(classes).toContain('text-base')
    expect(classes).toContain('bg-surface')
    expect(classes).not.toContain('absolute')
  })

  it('over a picture, sits in its top-left corner and takes its size from the picture, so it stays in the empty corner', () => {
    const classes = classesOf(
      badgeOf(render(<DateBadge date={DAY} size="lg" placement="picture" />).container),
    )

    expect(classes).toContain('absolute')
    expect(classes).toContain('top-[0.75em]')
    expect(classes).toContain('left-[0.75em]')
    // Every size is in `em` of this one size, which follows the picture's width (a size container)
    expect(classes).toContain('text-[length:var(--picture-badge-scale)]')
    expect(classes).toContain('bg-card/95')
  })
})
