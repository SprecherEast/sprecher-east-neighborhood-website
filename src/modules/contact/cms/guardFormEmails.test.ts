import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { FormEmailSettings } from '../domain/ports'
import { inMemoryContact } from '../testing/inMemoryContact'

/** The email cap keeps a per-process counter, so every test loads a fresh copy. */
async function loadGuards() {
  vi.resetModules()
  return import('./guardFormEmails')
}

type Guards = Awaited<ReturnType<typeof loadGuards>>
type BeforeEmailArgs = Parameters<ReturnType<Guards['guardFormEmails']>>
type Email = BeforeEmailArgs[0][number]

const HOUR = 60 * 60 * 1000

/** The guard, its flows holding form 1 with these settings; the spy sees what it asks. */
function guardFor(g: Guards, form: Partial<FormEmailSettings>) {
  const flows = inMemoryContact({ '1': form })
  const formEmailSettings = vi.spyOn(flows, 'formEmailSettings')
  return { guard: g.guardFormEmails(() => flows), formEmailSettings }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-20T12:00:00.000Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('guardFormEmails', () => {
  type Template = {
    emailTo?: string
    cc?: string
    bcc?: string
    replyTo?: string
    emailFrom?: string
  }

  /** Runs the guard against a form whose email settings are `templates`. */
  async function send(
    emails: Email[],
    templates: Template[],
    formId: unknown = 1,
    guards?: Guards,
  ) {
    const g = guards ?? (await loadGuards())
    const warn = vi.fn()
    const { guard, formEmailSettings } = guardFor(g, { emails: templates })
    const result = await guard(emails, {
      data: { form: formId },
      req: { payload: { logger: { warn } } },
    } as unknown as BeforeEmailArgs[1])
    return { result, warn, formEmailSettings }
  }

  const email = (overrides: Partial<Email> = {}): Email =>
    ({
      to: 'info@example.org',
      from: 'Sprecher East <website@example.org>',
      subject: 'Website message',
      html: '<p>Hello</p>',
      ...overrides,
    }) as Email

  it('sends an email addressed to a configured recipient unchanged', async () => {
    const owner = email({ replyTo: 'ana@example.com' })
    const { result, warn } = await send(
      [owner],
      [{ emailTo: 'info@example.org', replyTo: '{{email}}' }],
    )
    expect(result).toEqual([owner])
    expect(warn).not.toHaveBeenCalled()
  })

  it.each([
    ['To', { emailTo: '{{email}}' }],
    ['CC', { emailTo: 'info@example.org', cc: '{{email}}' }],
    ['BCC', { emailTo: 'info@example.org', bcc: 'x@example.org, {{email}}' }],
  ])('drops an email whose %s comes from what the visitor typed', async (_label, template) => {
    const { result, warn } = await send([email({ to: 'victim@example.com' })], [template])
    expect(result).toEqual([])
    expect(warn).toHaveBeenCalledWith('Form email addressed from submitted data was not sent')
  })

  it('decides per email, keeping the owner notification when the visitor copy is dropped', async () => {
    const visitorCopy = email({ to: 'ana@example.com' })
    const owner = email()
    const { result } = await send(
      [visitorCopy, owner],
      [{ emailTo: '{{email}}' }, { emailTo: 'info@example.org' }],
    )
    expect(result).toEqual([owner])
  })

  it('drops emails it cannot match to a form setting, and everything without a form', async () => {
    expect((await send([email(), email()], [{ emailTo: 'info@example.org' }])).result).toHaveLength(
      1,
    )
    const noForm = await send([email()], [{ emailTo: 'info@example.org' }], null)
    expect(noForm.result).toEqual([])
    expect(noForm.formEmailSettings).not.toHaveBeenCalled()
  })

  it('sends nothing for a form that is gone', async () => {
    const gone = await send([email()], [{ emailTo: 'info@example.org' }], 2)
    expect(gone.result).toEqual([])
    expect(gone.formEmailSettings).toHaveBeenCalledWith('2')
  })

  it('reads the form id from a populated form too', async () => {
    const { result, formEmailSettings } = await send([email()], [{ emailTo: 'info@example.org' }], {
      id: 1,
    })
    expect(result).toHaveLength(1)
    expect(formEmailSettings).toHaveBeenCalledWith('1')
  })

  it('sends from the default address when From comes from the visitor', async () => {
    const { result, warn } = await send(
      [email({ from: 'ana@example.com', replyTo: 'ana@example.com' })],
      [{ emailTo: 'info@example.org', emailFrom: '{{email}}' }],
    )
    // An empty From makes the email adapter use SMTP_FROM_NAME <SMTP_FROM_ADDRESS>
    expect(result).toEqual([email({ from: '', replyTo: 'ana@example.com' })])
    expect(warn).toHaveBeenCalledWith(
      'Form email From used submitted data; sent from the default address',
    )
  })

  it.each([
    ['a list', 'a@example.com, b@example.com'],
    ['a header injection', 'ana@example.com\r\nBcc: x@example.com'],
    ['junk', 'not an address'],
    ['nothing', ''],
  ])('replaces a visitor Reply-To that is %s with the From address', async (_label, replyTo) => {
    const { result, warn } = await send(
      [email({ replyTo })],
      [{ emailTo: 'info@example.org', replyTo: '{{email}}' }],
    )
    expect(result).toEqual([email({ replyTo: 'Sprecher East <website@example.org>' })])
    expect(warn).toHaveBeenCalledOnce()
  })

  it('caps form emails at 30 an hour across all submissions, warning once', async () => {
    const guards = await loadGuards()
    const templates = [{ emailTo: 'info@example.org' }]
    let sent = 0
    let warnings = 0
    for (let i = 0; i < 35; i++) {
      const { result, warn } = await send([email()], templates, 1, guards)
      sent += result.length
      warnings += warn.mock.calls.length
    }
    expect(sent).toBe(30)
    expect(warnings).toBe(1)

    vi.setSystemTime(Date.now() + HOUR)
    expect((await send([email()], templates, 1, guards)).result).toHaveLength(1)
  })

  /** Runs the guard for a submission from this sender, with the request's context. */
  async function sendFrom(confirmed: boolean) {
    const { guard } = guardFor(await loadGuards(), { emails: [{ emailTo: 'info@example.org' }] })
    const context: Record<string, unknown> = {}
    const result = await guard([email()], {
      data: { form: 1, senderEmail: 'ana@example.com', emailConfirmed: confirmed },
      req: { context, payload: { logger: { warn: vi.fn() } } },
    } as unknown as BeforeEmailArgs[1])
    return { result, context }
  }

  it('sends a confirmed sender’s message at once, marked confirmed', async () => {
    const { result, context } = await sendFrom(true)
    expect(result[0]?.html).toBe('<p>Hello</p><p>Sender’s email: confirmed.</p>')
    expect(context.heldFormEmails).toBeUndefined()
  })

  it('holds an unconfirmed sender’s emails for the confirmation instead of sending (#287)', async () => {
    const { result, context } = await sendFrom(false)
    expect(result).toEqual([])
    // As they'll go out later: after the safety rules, before the note and the cap
    expect(context.heldFormEmails).toEqual([email()])
  })

  it('sends nothing when the form asks for an email but the message has none (#287)', async () => {
    const warn = vi.fn()
    const { guard } = guardFor(await loadGuards(), {
      emails: [{ emailTo: 'info@example.org' }],
      fields: [{ blockType: 'email', name: 'email' }],
    })
    const context: Record<string, unknown> = {}
    const result = await guard([email()], {
      data: { form: 1, senderEmail: null, emailConfirmed: false },
      req: { context, payload: { logger: { warn } } },
    } as unknown as BeforeEmailArgs[1])
    expect(result).toEqual([])
    expect(context.heldFormEmails).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(
      'Form message without the email its form asks for: no email sent',
    )
  })

  it('adds no line when the submission has no sender address', async () => {
    const { result } = await send([email()], [{ emailTo: 'info@example.org' }])
    expect(result[0]?.html).toBe('<p>Hello</p>')
  })
})
