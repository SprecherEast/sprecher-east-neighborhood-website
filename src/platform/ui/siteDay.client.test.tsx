// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useSiteDay } from './siteDay.client'

/*
 * Today on a kept page (#2291): what the server wrote first, then the day it is where the site is, as
 * the browser's clock tells it.
 */

const ZONE = 'America/Chicago'

function Today({ builtOn }: { builtOn: string }) {
  return <p data-testid="day">{useSiteDay(builtOn, ZONE)}</p>
}
const shown = () => screen.getByTestId('day').textContent

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('useSiteDay', () => {
  it('writes the day the page was built into it, so the browser starts from the same one', () => {
    vi.setSystemTime(new Date('2027-01-20T18:00:00.000Z'))
    expect(renderToString(<Today builtOn="2027-01-10" />)).toContain('2027-01-10')
  })

  it('takes the day it is now on a page built earlier', () => {
    vi.setSystemTime(new Date('2027-01-20T18:00:00.000Z'))
    render(<Today builtOn="2027-01-10" />)
    expect(shown()).toBe('2027-01-20')
  })

  it('goes by the day in the site’s zone', () => {
    // 05:30 UTC on Jan 21 is 23:30 on Jan 20 in Madison
    vi.setSystemTime(new Date('2027-01-21T05:30:00.000Z'))
    render(<Today builtOn="2027-01-10" />)
    expect(shown()).toBe('2027-01-20')
  })

  it('never goes back before the day the page was built, on a device whose clock is behind', () => {
    vi.setSystemTime(new Date('2026-03-01T18:00:00.000Z'))
    render(<Today builtOn="2027-01-10" />)
    expect(shown()).toBe('2027-01-10')
  })

  it('looks again when its reader comes back to a page left open', () => {
    vi.setSystemTime(new Date('2027-01-20T18:00:00.000Z'))
    render(<Today builtOn="2027-01-20" />)
    vi.setSystemTime(new Date('2027-01-21T18:00:00.000Z'))
    expect(shown()).toBe('2027-01-20')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(shown()).toBe('2027-01-21')
  })
})
