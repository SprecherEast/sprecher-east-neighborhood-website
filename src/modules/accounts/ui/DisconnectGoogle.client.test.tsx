// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { message } from '@/platform/lib'
import { FORM_MESSAGES } from '@/platform/ui'
import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

const mocks = vi.hoisted(() => ({
  disconnectGoogle: vi.fn(),
  signOut: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}))
vi.mock('../actions', () => ({
  disconnectGoogle: mocks.disconnectGoogle,
  signOut: mocks.signOut,
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, refresh: mocks.refresh }),
}))

import { DisconnectGoogle } from './DisconnectGoogle.client'

beforeEach(() => {
  for (const fn of Object.values(mocks)) fn.mockReset()
  mocks.disconnectGoogle.mockResolvedValue({ ok: true })
  mocks.signOut.mockResolvedValue(undefined)
})
afterEach(cleanup)

const renderIt = () =>
  render(
    <section aria-label="Google">
      <DisconnectGoogle />
    </section>,
  )

const trigger = () => screen.getByRole('button', { name: 'Disconnect Google' })

const confirm = async () => {
  await userEvent.click(trigger())
  const dialog = await screen.findByRole('dialog', { name: 'Disconnect Google?' })
  await userEvent.click(within(dialog).getByRole('button', { name: 'Disconnect Google' }))
}

describe('DisconnectGoogle (#1353)', () => {
  it('asks first, says how to log in afterwards, and sends nothing yet', async () => {
    renderIt()
    await userEvent.click(trigger())
    const dialog = await screen.findByRole('dialog', { name: 'Disconnect Google?' })
    expect(
      within(dialog).getByText(
        /log in with your password or a passkey, or choose “Forgot your password\?”/,
      ),
    ).toBeTruthy()
    expect(within(dialog).getByText(/connect Google again any time/)).toBeTruthy()
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(mocks.disconnectGoogle).not.toHaveBeenCalled()
    await expectAccessible(document.body)
  })

  it('"Keep it" closes it, sends nothing and gives focus back to the button', async () => {
    renderIt()
    await userEvent.click(trigger())
    await userEvent.click(await screen.findByRole('button', { name: 'Keep it' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(mocks.disconnectGoogle).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger())
  })

  it('sends no input, then reloads the account page with the result for the card to show', async () => {
    renderIt()
    await confirm()
    expect(mocks.disconnectGoogle).toHaveBeenCalledExactlyOnceWith()
    expect(mocks.replace).toHaveBeenCalledWith('/account?social=disconnected', { scroll: false })
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })

  it('closes the dialog and says it worked, so a reload that never finishes leaves nothing spinning', async () => {
    renderIt()
    await confirm()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await screen.findByText(message('accounts.google.disconnected'))).toBeTruthy()
  })

  it('asks to log in again when the sign-in is too old, with the same "Log in again"', async () => {
    mocks.disconnectGoogle.mockResolvedValue({ ok: false, failure: 'sign-in-again' })
    renderIt()
    await confirm()
    expect((await screen.findByRole('status')).textContent).toContain(
      'please log in again first. Then you can disconnect Google.',
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(mocks.replace).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(document.body)
    await userEvent.click(screen.getByRole('button', { name: 'Log in again' }))
    expect(mocks.signOut).toHaveBeenCalledOnce()
    expect(mocks.push).toHaveBeenCalledWith('/login')
    await expectAccessible(document.body)
  })

  it('says it failed in one fixed message, and can be tried again', async () => {
    mocks.disconnectGoogle.mockResolvedValue({ ok: false, failure: 'failed', message: 'SQL error' })
    renderIt()
    await confirm()
    expect((await screen.findByRole('alert')).textContent).toContain(
      'We couldn’t disconnect Google. Please try again.',
    )
    expect(document.body.textContent).not.toContain('SQL')
    expect(trigger()).toBeTruthy()
  })

  it('says the connection failed when the request gets no answer', async () => {
    mocks.disconnectGoogle.mockRejectedValue(new Error('network'))
    renderIt()
    await confirm()
    expect((await screen.findByRole('alert')).textContent).toContain(FORM_MESSAGES.offline)
  })

  it('opening it again clears the last message', async () => {
    mocks.disconnectGoogle.mockResolvedValue({ ok: false, failure: 'failed' })
    renderIt()
    await confirm()
    await screen.findByRole('alert')
    await userEvent.click(trigger())
    await screen.findByRole('dialog')
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
