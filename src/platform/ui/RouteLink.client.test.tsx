// @vitest-environment jsdom
import { cleanup, fireEvent, render, renderHook } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { clearNavigations, useNavigationPending } from './navigationPending.client'
import { RouteLink } from './RouteLink.client'

// A link double that, like next/link, calls onNavigate on a tap and lets it cancel the move
const link = vi.hoisted(() => ({ pending: false, navigated: 0 }))
vi.mock('next/link', () => ({
  default: ({
    href,
    onNavigate,
    children,
    ...props
  }: ComponentProps<'a'> & { onNavigate?: (event: { preventDefault: () => void }) => void }) => (
    <a
      href={href}
      {...props}
      onClick={(event) => {
        event.preventDefault()
        let cancelled = false
        onNavigate?.({ preventDefault: () => (cancelled = true) })
        if (!cancelled) link.navigated += 1
      }}
    >
      {children}
    </a>
  ),
  useLinkStatus: () => ({ pending: link.pending }),
}))

afterEach(() => {
  link.pending = false
  link.navigated = 0
  clearNavigations()
  cleanup()
})

describe('RouteLink', () => {
  it('tells the progress bar while Next.js says its page is loading (#1966)', () => {
    const { result } = renderHook(() => useNavigationPending())
    link.pending = true
    render(<RouteLink href="/events">Events</RouteLink>)
    expect(result.current).toBe(true)
  })

  it('starts a move on a tap, which outlasts the link leaving the screen', () => {
    const { result } = renderHook(() => useNavigationPending())
    const { getByRole, unmount } = render(<RouteLink href="/events">Events</RouteLink>)
    fireEvent.click(getByRole('link'))
    unmount()
    expect(result.current).toBe(true)
    expect(link.navigated).toBe(1)
  })

  it('starts no move for a link to the page already open (#1966)', () => {
    const { result } = renderHook(() => useNavigationPending())
    const { getByRole } = render(<RouteLink href={window.location.pathname}>Home</RouteLink>)
    fireEvent.click(getByRole('link'))
    expect(result.current).toBe(false)
    expect(link.navigated).toBe(1)
  })

  it("passes the tap to the caller's onNavigate, and starts nothing when it cancels the move", () => {
    const { result } = renderHook(() => useNavigationPending())
    const onNavigate = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
    const { getByRole } = render(
      <RouteLink href="/events" onNavigate={onNavigate}>
        Events
      </RouteLink>,
    )
    fireEvent.click(getByRole('link'))
    expect(onNavigate).toHaveBeenCalledOnce()
    expect(result.current).toBe(false)
    expect(link.navigated).toBe(0)
  })
})
