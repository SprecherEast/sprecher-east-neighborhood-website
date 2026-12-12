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

  it('is one tile for both sizes, with a larger day at lg, so it fits the corner a picture leaves (#1840)', () => {
    const small = render(<DateBadge date={DAY} />).container
    const smallClasses = classesOf(badgeOf(small))
    const smallDay = classesOf(badgeOf(small).lastElementChild as HTMLElement)
    cleanup()
    const large = render(<DateBadge date={DAY} size="lg" />).container
    const largeClasses = classesOf(badgeOf(large))
    const largeDay = classesOf(badgeOf(large).lastElementChild as HTMLElement)

    expect(smallClasses).toContain('size-[3.5em]')
    expect(largeClasses).toContain('size-[3.5em]')
    expect(smallDay).toContain('text-[1.125em]')
    expect(largeDay).toContain('text-[1.5em]')
  })

  it('keeps its month at the site’s smallest label size wherever it is drawn, so it stays readable when the badge shrinks (#1840)', () => {
    const month = badgeOf(render(<DateBadge date={DAY} size="lg" placement="picture" />).container)
      .firstElementChild as HTMLElement

    expect(classesOf(month)).toContain('text-xs')
    expect(classesOf(month)).not.toContain('text-[0.75em]')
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

  it('over a picture, sits close to its top-left corner and takes its size from the picture, so it stays in the empty corner', () => {
    const classes = classesOf(
      badgeOf(render(<DateBadge date={DAY} size="lg" placement="picture" />).container),
    )

    expect(classes).toContain('absolute')
    expect(classes).toContain('top-[0.5em]')
    expect(classes).toContain('left-[0.5em]')
    // Every size is in `em` of this one size, which follows the picture's width (a size container)
    expect(classes).toContain('text-[length:var(--picture-badge-scale)]')
    expect(classes).toContain('bg-card/95')
    // The small shadow: a large one reaches past the corner on a small picture (#1840)
    expect(classes).toContain('shadow-sm')
    expect(classes).not.toContain('shadow-lg')
    // On a picture narrower than 20rem its tile is too small for a readable month, so it isn't
    // drawn there (#1840)
    expect(classes).toContain('@max-xs:hidden')
    expect(classes).not.toContain('@max-2xs:hidden')
  })
})
