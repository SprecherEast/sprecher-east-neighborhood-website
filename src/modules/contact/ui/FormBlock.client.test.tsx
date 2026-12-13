// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { HUMAN_CHECK_TOKEN_HEADER } from '@/platform/lib/humanCheck'

// The robot check, replaced by a widget that hands out a token for each reset
vi.mock(
  '@/platform/turnstile/TurnstileWidget.client',
  () => import('@/platform/turnstile/testing/fakeTurnstileWidget'),
)
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
// The CMS rich text isn't under test; the confirmation is a fixed line
vi.mock('@/platform/richtext/RichText', () => ({
  RichText: () => <p>Thanks, your message is on its way.</p>,
}))

import { fakeTurnstile } from '@/platform/turnstile/testing/fakeTurnstileWidget'

import type { RichTextValue } from '@/platform/lib/content'

import type { ContactForm } from '../domain/form'
import { CONFIRM_EMAIL_NOTE } from './confirmEmailNote'
import { FormBlock } from './FormBlock.client'

const text = { required: true, width: 'full', defaultValue: null } as const
const thanks = {} as RichTextValue

const form: ContactForm = {
  id: 7,
  title: 'Contact',
  confirmation: { kind: 'message', message: thanks },
  submitLabel: 'Send Message',
  fields: [
    { ...text, kind: 'text', name: 'name', label: 'Name' },
    { ...text, kind: 'email', name: 'email', label: 'Email' },
    { kind: 'message', message: thanks },
  ],
}

const fetchMock = vi.fn()

beforeEach(() => {
  fakeTurnstile.tokenFor = (reset) => `token-${reset}`
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(cleanup)

const fillAndSend = async () => {
  await userEvent.type(screen.getByRole('textbox', { name: /Name/ }), 'Ada')
  await userEvent.type(screen.getByRole('textbox', { name: /Email/ }), 'ada@example.com')
  await userEvent.click(screen.getByRole('button', { name: 'Send Message' }))
}

const sent = (call: number) => {
  const [url, init] = fetchMock.mock.calls[call] as [string, RequestInit]
  return {
    url,
    token: (init.headers as Record<string, string>)[HUMAN_CHECK_TOKEN_HEADER],
    body: JSON.parse(String(init.body)),
  }
}

describe('FormBlock', () => {
  it('sends the robot-check token and only the form’s fields, then confirms', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 201 }))
    render(<FormBlock intro={null} form={form} />)

    await fillAndSend()

    expect(fetchMock).toHaveBeenCalledOnce()
    const { url, token, body } = sent(0)
    expect(url).toMatch(/\/api\/form-submissions$/)
    expect(token).toBe('token-0')
    expect(body).toEqual({
      form: 7,
      submissionData: [
        { field: 'name', value: 'Ada' },
        { field: 'email', value: 'ada@example.com' },
      ],
    })
    expect((await screen.findByRole('status')).textContent).toBe(
      `Thanks, your message is on its way.${CONFIRM_EMAIL_NOTE}`,
    )
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('says nothing about a confirmation link when the form asks for no email (#274)', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 201 }))
    const noEmail = { ...form, fields: form.fields.filter((f) => f.kind !== 'email') }
    render(<FormBlock intro={null} form={noEmail} />)

    await userEvent.type(screen.getByRole('textbox', { name: /Name/ }), 'Ada')
    await userEvent.click(screen.getByRole('button', { name: 'Send Message' }))

    expect((await screen.findByRole('status')).textContent).toBe(
      'Thanks, your message is on its way.',
    )
  })

  it('still tells the sender to check their email when the form has no thank-you text', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 201 }))
    render(<FormBlock intro={null} form={{ ...form, confirmation: { kind: 'none' } }} />)

    await fillAndSend()

    expect((await screen.findByRole('status')).textContent).toBe(CONFIRM_EMAIL_NOTE)
  })

  it('after a failure shows a fixed text, never the server’s, and retries with a fresh token', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ errors: [{ message: 'SQLITE_ERROR: raw detail' }] }), {
        status: 500,
      }),
    )
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 201 }))
    render(<FormBlock intro={null} form={form} />)

    await fillAndSend()

    const alert = await screen.findByText(/wasn’t sent/)
    expect(alert.closest('[role="alert"]')).not.toBeNull()
    expect(document.body.textContent).not.toContain('SQLITE_ERROR')

    await userEvent.click(screen.getByRole('button', { name: 'Send Message' }))

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(sent(0).token).toBe('token-0')
    expect(sent(1).token).toBe('token-1')
  })

  it('waits for the robot check instead of sending without a token', async () => {
    fakeTurnstile.tokenFor = () => null
    render(<FormBlock intro={null} form={form} />)

    await fillAndSend()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(
      (await screen.findByText(/spam check is still running/)).closest('[role="alert"]'),
    ).not.toBeNull()
  })
})
