import { describe, expect, it, vi } from 'vitest'

import type { HeldEmail } from '../domain/heldEmail'
import { inMemorySubmissions, recordingFormEmailSender } from '../testing/inMemoryContact'
import { confirmSender } from './confirmSender'

const email = (subject: string): HeldEmail => ({
  to: 'team@example.org',
  from: 'Sprecher East <website@example.org>',
  replyTo: 'ana@example.com',
  subject,
  html: '<p>Hello</p>',
})

/** Ana's two waiting messages, the first holding two emails, on the in-memory store. */
function setup(cap = (emails: HeldEmail[]) => emails) {
  const submissions = inMemorySubmissions({}, [
    {
      id: '1',
      senderEmail: 'ana@example.com',
      emailConfirmed: false,
      heldEmails: [email('A'), email('B')],
    },
    { id: '2', senderEmail: 'ana@example.com', emailConfirmed: false, heldEmails: [email('C')] },
  ])
  const sender = recordingFormEmailSender()
  const log = { error: vi.fn() }
  const run = () => confirmSender({ submissions, sender, cap: vi.fn(cap), log }, 'ana@example.com')
  return { submissions, sender, log, run }
}

describe('confirmSender', () => {
  it('sends every held email, marked confirmed, then marks the messages confirmed', async () => {
    const { submissions, sender, run } = setup()
    await run()
    expect(sender.sent.map(({ subject, html }) => [subject, html])).toEqual(
      ['A', 'B', 'C'].map((subject) => [subject, '<p>Hello</p><p>Sender’s email: confirmed.</p>']),
    )
    expect(submissions.messages.every((m) => m.emailConfirmed && m.heldEmails === null)).toBe(true)
  })

  it('sends only what the site-wide cap lets out, with the note already added', async () => {
    const cap = vi.fn((emails: HeldEmail[]) => emails.slice(0, 1))
    const { sender, run } = setup(cap)
    await run()
    expect(sender.sent.map(({ subject }) => subject)).toEqual(['A', 'C'])
    expect(cap.mock.calls[0]?.[0]?.[0]?.html).toContain('Sender’s email: confirmed.')
  })

  it('marks the messages confirmed even when nothing could be sent', async () => {
    const { submissions, sender, log, run } = setup()
    vi.spyOn(sender, 'send').mockRejectedValue(new TypeError('no transport'))
    await run()
    expect(log.error).toHaveBeenCalledTimes(3)
    expect(log.error).toHaveBeenCalledWith(
      'Held email of form submission 2 could not be sent (TypeError)',
    )
    expect(submissions.messages.every((m) => m.emailConfirmed)).toBe(true)
  })

  it('lets a failure to mark the messages confirmed reach the caller, after the sends', async () => {
    const { submissions, sender, run } = setup()
    vi.spyOn(submissions, 'markConfirmed').mockRejectedValue(new Error('locked'))
    await expect(run()).rejects.toThrow('locked')
    expect(sender.sent).toHaveLength(3)
  })
})
