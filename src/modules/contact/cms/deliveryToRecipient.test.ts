import type { FormattedEmail } from '@payloadcms/plugin-form-builder/types'
import type { CollectionAfterChangeHook } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { EmailConfirmer } from '@/platform/lib/emailConfirmation'

import { fakeRequest } from '../testing/fakeRequest'
import {
  inMemoryContact,
  inMemorySubmissions,
  recordingFormEmailSender,
} from '../testing/inMemoryContact'

type AfterArgs = Parameters<CollectionAfterChangeHook>[0]

// The whole way of one message from an unconfirmed sender (#274): held when it is sent, stored on
// the message, then released when the sender confirms, to the recipient the form names in Admin
const CONTACT_FORM = {
  id: 1,
  fields: [{ blockType: 'email', name: 'email' }],
  emails: [{ emailTo: 'team@example.org', replyTo: '{{email}}', subject: 'Website message' }],
}

/** The email the form builder makes from that setting: To is the configured recipient. */
const ownerEmail: FormattedEmail = {
  to: 'team@example.org',
  from: '',
  replyTo: 'ana@example.com',
  subject: 'Website message',
  html: '<div>New message</div>',
}

describe('a verified message reaches the form’s configured recipient (#274)', () => {
  it('holds it until the click, then sends it to that recipient only, once', async () => {
    // Fresh email cap
    vi.resetModules()
    const { capFormEmails } = await import('./rateLimits')
    const { req } = fakeRequest()
    // The flows as cms.ts binds them, on the in-memory store, with the real email cap
    const submissions = inMemorySubmissions({ '1': CONTACT_FORM }, [
      { id: '7', senderEmail: 'ana@example.com', emailConfirmed: false, heldEmails: null },
    ])
    const sender = recordingFormEmailSender()
    const flows = inMemoryContact(
      {},
      {
        submissions,
        sender,
        cap: (emails) => capFormEmails(emails, req.payload.logger),
        log: req.payload.logger,
      },
    )
    const guardFormEmails = (await import('./guardFormEmails')).guardFormEmails(() => flows)
    const senderEmail = await import('./senderEmail')
    const requestSenderConfirmation = (confirmer: EmailConfirmer) =>
      senderEmail.requestSenderConfirmation(
        () => confirmer,
        () => flows,
      )
    const markSubmissionsConfirmed = senderEmail.markSubmissionsConfirmed(() => flows)
    const { sent } = sender

    const data = { form: 1, senderEmail: 'ana@example.com', emailConfirmed: false }
    const confirmer: EmailConfirmer = { isConfirmed: vi.fn(), request: vi.fn(async () => {}) }

    // 1. Sent: nothing goes out, the emails wait on the message
    expect(await guardFormEmails([ownerEmail], { data, req } as never)).toEqual([])
    await requestSenderConfirmation(confirmer)({
      data,
      doc: { id: 7 },
      operation: 'create',
      req,
    } as unknown as AfterArgs)
    expect(sent).toEqual([])
    expect(confirmer.request).toHaveBeenCalledWith('ana@example.com')
    expect(submissions.messages[0]?.heldEmails).toEqual([ownerEmail])

    // 2. Confirmed: the message goes to the form's recipient, marked confirmed
    await markSubmissionsConfirmed(req)('ana@example.com')
    expect(sent).toEqual([
      { ...ownerEmail, html: '<div>New message</div><p>Sender’s email: confirmed.</p>' },
    ])
    expect(submissions.messages[0]).toMatchObject({ emailConfirmed: true, heldEmails: null })

    // 3. A second confirmation sends nothing more
    await markSubmissionsConfirmed(req)('ana@example.com')
    expect(sent).toHaveLength(1)
  })
})
