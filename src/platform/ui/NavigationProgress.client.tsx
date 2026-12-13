'use client'

import { useEffect, useState } from 'react'

import { cn } from '@/platform/lib/cn'

import { clearNavigations, useNavigationPending } from './navigationPending.client'

/** How long a page move may take before the bar shows: a quick one shows nothing, so nothing flashes */
export const NAVIGATION_PROGRESS_DELAY_MS = 150
/** How long the finished bar stays while it fills and fades */
const FINISH_MS = 450

type State = 'idle' | 'loading' | 'done'

const STATE_CLASS: Record<State, string> = {
  idle: 'opacity-0',
  // Creeps toward the end while the page loads; still and full for a reader who asked for less motion
  loading: 'nav-progress-grow',
  // Fills, then fades
  done: 'opacity-0 motion-safe:transition-opacity motion-safe:delay-150 motion-safe:duration-300',
}

/**
 * The thin bar along the top of the screen while the next page loads (#1966), for every page move
 * the store knows about (links through `AppLink`). It waits a moment before it shows, creeps toward
 * the end while the page loads, then fills and fades. Screen readers don't see it: while it shows,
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
      className="pointer-events-none fixed inset-x-0 top-0 z-60 h-0.75"
    >
      <div className={cn('h-full origin-left bg-primary-fill', STATE_CLASS[state])} />
    </div>
  )
}
