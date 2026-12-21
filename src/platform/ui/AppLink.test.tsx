// @vitest-environment jsdom
import { cleanup, render, renderHook } from '@testing-library/react'
import type * as NextLinkModule from 'next/link'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppLink } from './AppLink'
import { clearNavigations, useNavigationPending } from './navigationPending.client'

const status = vi.hoisted(() => ({ pending: false }))
vi.mock('next/link', async (importOriginal) => ({
  ...(await importOriginal<typeof NextLinkModule>()),
  useLinkStatus: () => status,
}))

afterEach(() => {
  status.pending = false
  clearNavigations()
  cleanup()
})

describe('AppLink', () => {
  it('tells the progress bar while its page is loading, through RouteLink (#1966)', () => {
    const { result } = renderHook(() => useNavigationPending())
    status.pending = true
    render(<AppLink href="/events">Events</AppLink>)
    expect(result.current).toBe(true)
  })

  it('tells it nothing while no page is loading', () => {
    const { result } = renderHook(() => useNavigationPending())
    render(<AppLink href="/events">Events</AppLink>)
    expect(result.current).toBe(false)
  })

  it('stays a plain link with only its text for an in-page link', () => {
    const { container } = render(<AppLink href="#main-content">Skip to content</AppLink>)
    const link = container.querySelector('a')
    expect(link?.getAttribute('href')).toBe('#main-content')
    expect(link?.textContent).toBe('Skip to content')
  })
})
