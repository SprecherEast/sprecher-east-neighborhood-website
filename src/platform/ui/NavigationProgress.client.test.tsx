// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NAVIGATION_PROGRESS_DELAY_MS, NavigationProgress } from './NavigationProgress.client'
import { beginNavigation, clearNavigations, followNavigation } from './navigationPending.client'
import { expectAccessible } from './testing/expectAccessible'

const bar = () => document.querySelector('[data-navigation-progress]')
const main = () => document.getElementById('main-content')

beforeEach(() => {
  vi.useFakeTimers()
  document.body.innerHTML = '<main id="main-content"></main>'
})
afterEach(() => {
  clearNavigations()
  cleanup()
  vi.useRealTimers()
  document.body.innerHTML = ''
})

const wait = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe('NavigationProgress', () => {
  it('ends a move from a link that left the screen once the address changes', async () => {
    render(<NavigationProgress target="main-content" />)
    act(() => followNavigation(window.location.href, '/events', Date.now()))
    await wait(NAVIGATION_PROGRESS_DELAY_MS + 10)
    expect(bar()?.getAttribute('data-state')).toBe('loading')
    act(() => window.history.pushState(null, '', '/events'))
    await wait(100)
    expect(bar()?.getAttribute('data-state')).toBe('done')
    window.history.pushState(null, '', '/')
  })

  it('shows nothing for a move that ends before the delay', async () => {
    render(<NavigationProgress target="main-content" />)
    let end = () => {}
    act(() => {
      end = beginNavigation()
    })
    await wait(NAVIGATION_PROGRESS_DELAY_MS - 10)
    act(() => end())
    await wait(1000)
    expect(bar()?.getAttribute('data-state')).toBe('idle')
  })

  it('shows the bar once a move has taken longer than the delay, and finishes it when it ends', async () => {
    render(<NavigationProgress target="main-content" />)
    let end = () => {}
    act(() => {
      end = beginNavigation()
    })
    await wait(NAVIGATION_PROGRESS_DELAY_MS + 10)
    expect(bar()?.getAttribute('data-state')).toBe('loading')
    act(() => end())
    expect(bar()?.getAttribute('data-state')).toBe('done')
    await wait(1000)
    expect(bar()?.getAttribute('data-state')).toBe('idle')
  })

  it('marks the page content busy only while the bar shows', async () => {
    render(<NavigationProgress target="main-content" />)
    let end = () => {}
    act(() => {
      end = beginNavigation()
    })
    expect(main()?.hasAttribute('aria-busy')).toBe(false)
    await wait(NAVIGATION_PROGRESS_DELAY_MS + 10)
    expect(main()?.getAttribute('aria-busy')).toBe('true')
    act(() => end())
    expect(main()?.hasAttribute('aria-busy')).toBe(false)
  })

  it('clears a move left over when the browser restores the page from its back and forward cache', async () => {
    render(<NavigationProgress target="main-content" />)
    act(() => {
      beginNavigation()
    })
    await wait(NAVIGATION_PROGRESS_DELAY_MS + 10)
    expect(bar()?.getAttribute('data-state')).toBe('loading')
    act(() => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    })
    await wait(1000)
    expect(bar()?.getAttribute('data-state')).toBe('idle')
    expect(main()?.hasAttribute('aria-busy')).toBe(false)
  })

  it('is hidden from screen readers, which hear the page is busy instead', async () => {
    const { container } = render(<NavigationProgress target="main-content" />)
    expect(bar()?.getAttribute('aria-hidden')).toBe('true')
    vi.useRealTimers()
    await expectAccessible(container)
  })
})
