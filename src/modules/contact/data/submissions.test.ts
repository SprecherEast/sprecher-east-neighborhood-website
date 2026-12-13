import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { formEmailSenderFor, submissionStoreFor } from './submissions'

// What only the Payload adapter promises, beyond the contract (`forms.test.ts`): which reads skip
// access and which keep it, and that a held email goes out with its own headers.

const requestWith = (payload: Record<string, unknown>) => ({ payload }) as unknown as PayloadRequest

describe('the Payload storage of contact messages', () => {
  it('reads a form’s fields with the visitor’s access, and an unknown form as none', async () => {
    const findByID = vi.fn(async () => ({ fields: [{ blockType: 'email', name: 'email' }] }))
    const req = requestWith({ findByID })
    expect(await submissionStoreFor(req).formFields('1')).toEqual([
      { blockType: 'email', name: 'email' },
    ])
    expect(findByID).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'forms',
        id: 1,
        select: { fields: true },
        // A form's fields are public; an unknown form must give the usual validation error
        overrideAccess: false,
        disableErrors: true,
        req,
      }),
    )
  })

  it('reads a sender’s waiting messages with their held emails, which only the server sees', async () => {
    const find = vi.fn(async () => ({ docs: [{ id: 7, heldEmails: null }] }))
    const req = requestWith({ find })
    expect(await submissionStoreFor(req).waitingFor('ana@example.com')).toEqual([
      { id: '7', heldEmails: [] },
    ])
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'form-submissions',
        overrideAccess: true,
        showHiddenFields: true,
        pagination: false,
        req,
      }),
    )
  })

  it('writes the held emails without hooks, and marks messages confirmed for anyone clicking', async () => {
    const updateOne = vi.fn(async () => null)
    const update = vi.fn(async () => ({ docs: [] }))
    const req = requestWith({ db: { updateOne }, update })
    const store = submissionStoreFor(req)
    await store.clearHeldEmails('7')
    expect(updateOne).toHaveBeenCalledExactlyOnceWith({
      collection: 'form-submissions',
      id: 7,
      data: { heldEmails: null },
      req,
      returning: false,
    })
    await store.markConfirmed('ana@example.com')
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { emailConfirmed: true }, overrideAccess: true, req }),
    )
  })
})

describe('the Payload sender of a message’s own emails', () => {
  it('sends each one as it was made: from, reply-to, cc and bcc kept', async () => {
    const sendEmail = vi.fn(async () => {})
    const email = {
      to: 'team@example.org',
      cc: 'board@example.org',
      bcc: 'archive@example.org',
      from: 'Sprecher East <website@example.org>',
      replyTo: 'ana@example.com',
      subject: 'Website message',
      html: '<p>Hello</p>',
    }
    await formEmailSenderFor(requestWith({ sendEmail })).send(email)
    expect(sendEmail).toHaveBeenCalledExactlyOnceWith(email)
  })

  it('rejects when the transport fails, for the caller to log', async () => {
    const sendEmail = vi.fn(async () => {
      throw new Error('SMTP down')
    })
    await expect(
      formEmailSenderFor(requestWith({ sendEmail })).send({
        to: 'team@example.org',
        from: '',
        subject: 'Website message',
        html: '<p>Hello</p>',
      }),
    ).rejects.toThrow('SMTP down')
  })
})
