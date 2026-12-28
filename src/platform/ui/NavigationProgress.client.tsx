'use client'

import { useEffect, useState } from 'react'

import { cn } from '@/platform/ui/cn'

import {
  clearNavigations,
  settleNavigations,
  useNavigationPending,
} from './navigationPending.client'

/** How long a page move may take before the bar shows: a quick one shows nothing, so nothing flashes */
export const NAVIGATION_PROGRESS_DELAY_MS = 150
/** How long the finished bar stays while it fills and fades */
const FINISH_MS = 450
/** How often a move that ends when the address changes is checked, while one is on its way */
const SETTLE_EVERY_MS = 50

type State = 'idle' | 'loading' | 'done'

/** The whole bar, track and fill together: hidden when idle, shown while loading, faded once done */
const STATE_CLASS: Record<State, string> = {
  idle: 'opacity-0',
  loading: 'opacity-100',
  done: 'opacity-0 motion-safe:transition-opacity motion-safe:delay-150 motion-safe:duration-300',
}

/** The fill: creeps toward the end while the page loads (still and full for a reader who asked for less motion), then fills */
const FILL_CLASS: Record<State, string> = {
  idle: 'scale-x-0',
  loading: 'nav-progress-grow',
  done: 'scale-x-100 motion-safe:transition-transform motion-safe:duration-150',
}

/**
 * The bar along the top of the screen while the next page loads.
 * The bar along the top of the screen while the next page loads (#1966), for every page move
 * the store knows about (links through `AppLink`). While one is on its way, it checks the address
 * every 50 ms, so a move from a link that left the screen ends when the new page shows. It waits a moment before it shows, then a
 * faint track spans the whole width while a strong fill creeps across it, so the bar is plain to see on a phone; when the page
 * arrives the fill reaches the end and the bar fades. Both use `primary-strong`, the primary color that passes on the page's
 * own surfaces in every theme. Screen readers don't see it: while it shows,
 * the page content (`target`, the `<main>` element's id) is marked busy, and Next.js announces the
 * new page. A move left over when the browser restores the page from its back and forward cache is
 * forgotten, so the bar never hangs on a page that is already there.
 */
export function NavigationProgress({ target }: { target: string }) {
  const pending = useNavigationPending()
  const [state, setState] = useState<State>('idle')

  useEffect(() => {
    if (pending) {
      const timer = setTimeout(() => setState('loading'), NAVIGATION_PROGRESS_DELAY_MS)
      return () => clearTimeout(timer)
    }
    setState((current) => (current === 'loading' ? 'done' : current))
  }, [pending])

  useEffect(() => {
    if (!pending) return
    const settle = () => settleNavigations(window.location.href, Date.now())
    const timer = setInterval(settle, SETTLE_EVERY_MS)
    return () => clearInterval(timer)
  }, [pending])

  useEffect(() => {
    if (state !== 'done') return
    const timer = setTimeout(() => setState('idle'), FINISH_MS)
    return () => clearTimeout(timer)
  }, [state])

  useEffect(() => {
    if (state !== 'loading') return
    const content = document.getElementById(target)
    content?.setAttribute('aria-busy', 'true')
    return () => content?.removeAttribute('aria-busy')
  }, [state, target])

  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) clearNavigations()
    }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  return (
    <div
      data-navigation-progress
      data-state={state}
      aria-hidden="true"
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-60 h-1 bg-primary-strong/25',
        STATE_CLASS[state],
      )}
    >
      <div className={cn('h-full origin-left bg-primary-strong', FILL_CLASS[state])} />
    </div>
  )
}
