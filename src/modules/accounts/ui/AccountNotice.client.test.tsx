// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

vi.mock('../actions', () => ({ signOut: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))

import { AccountNotice, type AccountNoticeValue } from './AccountNotice.client'

afterEach(cleanup)

const done: AccountNoticeValue = { tone: 'success', text: 'Done.', logInAgain: false }
const old: AccountNoticeValue = { tone: 'warning', text: 'Log in again first.', logInAgain: true }

describe('AccountNotice', () => {
  it('shows the message and takes focus, with no "Log in again"', async () => {
    const { container } = render(<AccountNotice notice={done} onLogInAgainFailed={vi.fn()} />)
    expect(screen.getByText('Done.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Log in again' })).toBeNull()
    expect(container.contains(document.activeElement)).toBe(true)
    await expectAccessible(container)
  })

  it('offers "Log in again" for an old sign-in, and moves focus to each new message', () => {
    const { container, rerender } = render(
      <AccountNotice notice={done} onLogInAgainFailed={vi.fn()} />,
    )
    ;(document.body as HTMLElement).focus()
    rerender(<AccountNotice notice={old} onLogInAgainFailed={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Log in again' })).toBeTruthy()
    expect(container.contains(document.activeElement)).toBe(true)
  })
})
