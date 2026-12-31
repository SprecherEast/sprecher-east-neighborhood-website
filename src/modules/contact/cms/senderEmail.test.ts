import type { CollectionAfterChangeHook, CollectionBeforeChangeHook, PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { EmailConfirmer } from '@/platform/lib/emailConfirmation'

import type { HeldEmail } from '../domain/heldEmail'
import {
  inMemoryContact,
  inMemorySubmissions,
  recordingFormEmailSender,
  type StoredSubmission,
} from '../testing/inMemoryContact'
import {
  markSubmissionsConfirmed,
  recordSenderEmail,
  requestSenderConfirmation,
  senderEmailFields,
} from './senderEmail'

const CONTACT_FORM = {
  fields: [
    { blockType: 'text', name: 'name' },
    { blockType: 'email', name: 'email' },
  ],
}

/** A confirmer that answers `confirmed` and records what it was asked to send. */
const fakeConfirmer = (confirmed = false) =>
  ({
    isConfirmed: vi.fn(async () => confirmed),
    request: vi.fn(async () => {}),
  }) satisfies EmailConfirmer

type BeforeArgs = Parameters<CollectionBeforeChangeHook>[0]
type AfterArgs = Parameters<CollectionAfterChangeHook>[0]

/** Runs recordSenderEmail for a submission with these values, form 1 being the contact form. */
async function record(
  confirmer: EmailConfirmer,
  data: Record<string, unknown>,
  operation = 'create',
) {
  const flows = inMemoryContact({ '1': CONTACT_FORM })
  const recordSender = vi.spyOn(flows, 'recordSender')
  const confirmerFor = vi.fn((_req: PayloadRequest) => confirmer)
  const req = { payload: {} }
  const result = await recordSenderEmail(
    confirmerFor,
    () => flows,
  )({
    data: { form: 1, ...data },
    operation,
    req,
  } as unknown as BeforeArgs)
  return { result, recordSender, confirmerFor, req }
}

describe('recordSenderEmail', () => {
  it('records the address from the form’s email field and whether it is confirmed', async () => {
    const confirmer = fakeConfirmer(true)
    const rows = [{ field: 'email', value: 'Ana@Example.com' }]
    const { result, recordSender, confirmerFor, req } = await record(confirmer, {
      submissionData: rows,
    })
    expect(result).toMatchObject({ senderEmail: 'ana@example.com', emailConfirmed: true })
    expect(recordSender).toHaveBeenCalledWith('1', rows)
    // Asked of the confirmer for the hook's own request, about the address it recorded (#1903)
    expect(confirmerFor).toHaveBeenCalledExactlyOnceWith(req)
    expect(confirmer.isConfirmed).toHaveBeenCalledExactlyOnceWith('ana@example.com')
  })

  it('overwrites what a visitor sent for these fields', async () => {
    const { result } = await record(fakeConfirmer(), {
      senderEmail: 'someone-else@example.com',
      emailConfirmed: true,
      // Emails a visitor writes themselves would go out as written once they confirm (#287)
      heldEmails: [{ to: 'victim@example.net', from: 'ceo@bank.example', html: '<p>Pay</p>' }],
      submissionData: [{ field: 'name', value: 'Ana' }],
    })
    expect(result).toMatchObject({ senderEmail: null, emailConfirmed: false, heldEmails: null })
  })

  it('reads the form id from a populated form too', async () => {
    const { result } = await record(fakeConfirmer(), {
      form: { id: 1 },
      submissionData: [{ field: 'email', value: 'ana@example.com' }],
    })
    expect(result).toMatchObject({ senderEmail: 'ana@example.com' })
  })

  it('records no sender when the form is gone', async () => {
    const confirmer = fakeConfirmer(true)
    const { result } = await record(confirmer, {
      form: 99,
      submissionData: [{ field: 'email', value: 'ana@example.com' }],
    })
    expect(result).toMatchObject({ senderEmail: null, emailConfirmed: false })
    expect(confirmer.isConfirmed).not.toHaveBeenCalled()
  })

  it('leaves updates alone', async () => {
    const confirmer = fakeConfirmer(true)
    const { result, recordSender } = await record(confirmer, { emailConfirmed: true }, 'update')
    expect(result).toEqual({ form: 1, emailConfirmed: true })
    expect(recordSender).not.toHaveBeenCalled()
  })
})

const heldEmail = {
  to: 'info@example.org',
  from: 'Sprecher East <website@example.org>',
  subject: 'Website message',
  html: '<p>Hello</p>',
}

describe('heldEmails field', () => {
  it('can’t be written or read through the API: only the server sets it (#287)', () => {
    const field = senderEmailFields.find((f) => 'name' in f && f.name === 'heldEmails')
    const access = field && 'access' in field ? field.access : undefined
    expect(field).toMatchObject({ type: 'json', hidden: true })
    for (const operation of ['create', 'update', 'read'] as const) {
      expect(access?.[operation]?.({} as never)).toBe(false)
    }
  })
})

/** These messages, the flows on them, the sender they send through and the log they report to. */
function contactWith(messages: StoredSubmission[]) {
  const submissions = inMemorySubmissions({}, messages)
  const sender = recordingFormEmailSender()
  const log = { error: vi.fn() }
  const flows = inMemoryContact({}, { submissions, sender, log })
  return { submissions, sender, log, flows, flowsFor: () => flows }
}

const waiting = (id: string, heldEmails: HeldEmail[] | null, senderEmail = 'ana@example.com') => ({
  id,
  senderEmail,
  emailConfirmed: false,
  heldEmails,
})

describe('requestSenderConfirmation', () => {
  const run = (
    confirmer: EmailConfirmer,
    data: Record<string, unknown>,
    operation = 'create',
    context: Record<string, unknown> = {},
  ) => {
    const contact = contactWith([waiting('7', null)])
    const req = { context, payload: { logger: { error: vi.fn() } } }
    const confirmerFor = vi.fn((_req: PayloadRequest) => confirmer)
    return requestSenderConfirmation(
      confirmerFor,
      contact.flowsFor,
    )({
      data,
      doc: { id: 7 },
      operation,
      req,
    } as unknown as AfterArgs).then(() => ({ req, contact, confirmerFor }))
  }

  it('stores the held emails on the new message, then asks the sender to confirm (#287)', async () => {
    const confirmer = fakeConfirmer()
    const { req, contact, confirmerFor } = await run(
      confirmer,
      { senderEmail: 'ana@example.com', emailConfirmed: false },
      'create',
      { heldFormEmails: [heldEmail] },
    )
    expect(contact.submissions.messages[0]?.heldEmails).toEqual([heldEmail])
    expect(req.context.heldFormEmails).toBeUndefined()
    // The confirmer for the hook's own request, which reads its client IP for the limits (#1903)
    expect(confirmerFor).toHaveBeenCalledExactlyOnceWith(req)
    expect(confirmer.request).toHaveBeenCalledExactlyOnceWith('ana@example.com')
  })

  it('still asks the sender when storing the held emails fails, and logs it', async () => {
    const confirmer = fakeConfirmer()
    const { flows } = contactWith([])
    vi.spyOn(flows, 'holdFormEmails').mockRejectedValue(new Error('locked'))
    const error = vi.fn()
    const req = { context: { heldFormEmails: [heldEmail] }, payload: { logger: { error } } }
    await requestSenderConfirmation(
      () => confirmer,
      () => flows,
    )({
      data: { senderEmail: 'ana@example.com', emailConfirmed: false },
      doc: { id: 7 },
      operation: 'create',
      req,
    } as unknown as AfterArgs)
    expect(error).toHaveBeenCalledWith(
      'Form emails of submission 7 could not be held for confirmation (Error)',
    )
    expect(confirmer.request).toHaveBeenCalled()
  })

  it('sends nothing to a confirmed sender, without an address, or on update', async () => {
    const confirmer = fakeConfirmer()
    await run(confirmer, { senderEmail: 'ana@example.com', emailConfirmed: true })
    await run(confirmer, { senderEmail: null, emailConfirmed: false })
    await run(confirmer, { senderEmail: 'ana@example.com', emailConfirmed: false }, 'update')
    expect(confirmer.request).not.toHaveBeenCalled()
  })
})

describe('markSubmissionsConfirmed', () => {
  const req = {} as PayloadRequest

  it('sends each held email once, marked confirmed, then marks the messages confirmed', async () => {
    const contact = contactWith([
      waiting('7', [heldEmail]),
      waiting('8', null),
      waiting('9', [{ ...heldEmail, subject: 'Ben’s' }], 'ben@example.com'),
    ])
    const flowsFor = vi.fn(contact.flowsFor)
    // Cleared before it's sent, so a second confirmation finds nothing to send
    const clear = vi.spyOn(contact.submissions, 'clearHeldEmails')
    const send = vi.spyOn(contact.sender, 'send')
    await markSubmissionsConfirmed(flowsFor)(req)('ana@example.com')

    expect(flowsFor).toHaveBeenCalledWith(req)
    expect(clear).toHaveBeenCalledExactlyOnceWith('7')
    expect(clear.mock.invocationCallOrder[0]).toBeLessThan(send.mock.invocationCallOrder[0] ?? 0)
    expect(contact.sender.sent).toEqual([
      { ...heldEmail, html: '<p>Hello</p><p>Sender’s email: confirmed.</p>' },
    ])
    expect(contact.submissions.messages).toMatchObject([
      { id: '7', emailConfirmed: true, heldEmails: null },
      { id: '8', emailConfirmed: true },
      // Another sender's message waits on
      { id: '9', emailConfirmed: false, heldEmails: [expect.anything()] },
    ])

    await markSubmissionsConfirmed(flowsFor)(req)('ana@example.com')
    expect(contact.sender.sent).toHaveLength(1)
  })

  it('keeps releasing the other messages when one fails, and logs its id', async () => {
    const contact = contactWith([
      waiting('7', [heldEmail]),
      waiting('8', [{ ...heldEmail, subject: 'Second' }]),
    ])
    vi.spyOn(contact.submissions, 'clearHeldEmails').mockRejectedValueOnce(new Error('locked'))
    await markSubmissionsConfirmed(contact.flowsFor)(req)('ana@example.com')
    expect(contact.log.error).toHaveBeenCalledWith(
      'Held emails of form submission 7 could not be released (Error)',
    )
    expect(contact.sender.sent).toEqual([expect.objectContaining({ subject: 'Second' })])
  })

  it('logs a held email that fails to send, and still marks the messages', async () => {
    const contact = contactWith([waiting('7', [heldEmail])])
    vi.spyOn(contact.sender, 'send').mockRejectedValue(new Error('SMTP down for info@example.org'))
    await markSubmissionsConfirmed(contact.flowsFor)(req)('ana@example.com')
    expect(contact.log.error).toHaveBeenCalledWith(
      'Held email of form submission 7 could not be sent (Error)',
    )
    expect(contact.submissions.messages[0]?.emailConfirmed).toBe(true)
  })
})

describe('takeHeldEmails', () => {
  it('hands the held emails over once, so a second submission can’t pick them up', async () => {
    const { takeHeldEmails } = await import('./heldEmails')
    const context: Record<string, unknown> = { heldFormEmails: [heldEmail] }
    expect(takeHeldEmails(context)).toEqual([heldEmail])
    expect(takeHeldEmails(context)).toEqual([])
  })
})
