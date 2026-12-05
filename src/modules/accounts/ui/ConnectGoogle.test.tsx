// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

vi.mock('../actions', () => ({ signOut: vi.fn(), disconnectGoogle: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))

import { ConnectGoogle } from './ConnectGoogle'
import { LINK_RESULT_NOTICES, parseLinkResult } from './googleLinkMessages'

afterEach(cleanup)

describe('ConnectGoogle', () => {
  it('offers a plain GET form to the link start, in a card named Google', async () => {
    const { container } = render(
      <main>
        <ConnectGoogle connection="available" />
      </main>,
    )
    expect(screen.getByRole('region', { name: 'Google' })).toBeTruthy()
    const button = screen.getByRole('button', { name: 'Connect Google' })
    expect(button.getAttribute('type')).toBe('submit')
    const form = button.closest('form')
    expect(form?.getAttribute('action')).toBe('/auth/google/link')
    expect(form?.getAttribute('method')).toBe('get')
    expect(screen.getByText(/This works right after you log in/)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/ask for your password/)
    await expectAccessible(container)
  })

  it('says Google is connected, with only "Disconnect Google", once the account has it (#1353)', async () => {
    const { container } = render(
      <main>
        <ConnectGoogle connection="connected" />
      </main>,
    )
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Disconnect Google'])
    expect(screen.queryByRole('button', { name: 'Connect Google' })).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('Google is connected')
    await expectAccessible(container)
  })

  it('announces how a connect ended, as one message, and never as anything but a fixed text', () => {
    render(<ConnectGoogle connection="connected" result="linked" />)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status').textContent).toContain('Next time, log in with Google')
    cleanup()
    render(<ConnectGoogle connection="available" result="taken" />)
    expect(screen.getByRole('alert').textContent).toContain('already connected to an account here')
    // The button stays, so the person can choose another Google account
    expect(screen.getByRole('button', { name: 'Connect Google' })).toBeTruthy()
    cleanup()
    render(<ConnectGoogle connection="available" result="sign-in-again" />)
    expect(screen.getByRole('status').textContent).toContain('please log in again first')
    // Not a dead end: the same "Log in again" the passkey card has
    expect(screen.getByRole('button', { name: 'Log in again' })).toBeTruthy()
    cleanup()
    render(<ConnectGoogle connection="available" result="taken" />)
    expect(screen.queryByRole('button', { name: 'Log in again' })).toBeNull()
    cleanup()
    // A crafted address can't say Google is connected when it isn't
    render(<ConnectGoogle connection="available" result="linked" />)
    expect(screen.queryByText(/Google is connected/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Connect Google' })).toBeTruthy()
    cleanup()
    // After a disconnect, the card says so above "Connect Google" (#1353)
    render(<ConnectGoogle connection="available" result="disconnected" />)
    expect(screen.getByRole('status').textContent).toContain('Google is disconnected')
    expect(screen.getByRole('button', { name: 'Connect Google' })).toBeTruthy()
    cleanup()
    // and a crafted address can't say it's disconnected while it's connected
    render(<ConnectGoogle connection="connected" result="disconnected" />)
    expect(screen.queryByText(/Google is disconnected/)).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('Google is connected')
    cleanup()
    const { container } = render(<ConnectGoogle connection="available" result="<script>" />)
    expect(container.querySelector('[role=alert],[role=status]')).toBeNull()
  })
})

describe('parseLinkResult', () => {
  it('knows each outcome and nothing else, not even inherited names', () => {
    for (const key of Object.keys(LINK_RESULT_NOTICES)) {
      expect(parseLinkResult(key)).toBe(
        LINK_RESULT_NOTICES[key as keyof typeof LINK_RESULT_NOTICES],
      )
    }
    for (const bad of ['toString', '__proto__', '', undefined, ['linked'], 7]) {
      expect(parseLinkResult(bad)).toBeNull()
    }
  })

  it('keeps each text to the length of a site message', () => {
    for (const { text } of Object.values(LINK_RESULT_NOTICES)) {
      expect(text.split(/\s+/).length).toBeLessThanOrEqual(30)
    }
  })
})
