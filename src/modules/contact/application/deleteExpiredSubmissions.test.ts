import { describe, expect, it, vi } from 'vitest'

import { inMemorySubmissions, type StoredSubmission } from '../testing/inMemoryContact'
import { deleteExpiredSubmissions } from './deleteExpiredSubmissions'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const NOW = Date.parse('2026-10-24T12:00:00.000Z')
const iso = (ms: number) => new Date(ms).toISOString()
/** 12 calendar months before NOW. */
const YEAR_AGO = Date.parse('2025-10-24T12:00:00.000Z')

const message = (
  id: string,
  createdAt: number,
  more: Partial<StoredSubmission> = {},
): StoredSubmission => ({
  id,
  createdAt: iso(createdAt),
  senderEmail: 'ana@example.com',
  emailConfirmed: true,
  retentionHold: false,
  heldEmails: null,
  ...more,
})

/** The contact form ('1') asks for an email; the survey ('2') doesn't. */
const FORMS = {
  '1': { fields: [{ blockType: 'email', name: 'email' }] },
  '2': { fields: [{ blockType: 'text', name: 'name' }] },
}

const ids = (messages: StoredSubmission[]) => messages.map(({ id }) => id)

describe('deleteExpiredSubmissions (#274)', () => {
  it('deletes unconfirmed messages after 48 hours and confirmed ones 12 months after the last', async () => {
    const submissions = inMemorySubmissions(FORMS, [
      message('1', NOW - 49 * HOUR, { emailConfirmed: false }),
      message('2', NOW - 47 * HOUR, { emailConfirmed: false }),
      message('3', YEAR_AGO - DAY, { senderEmail: 'ben@example.com' }),
      message('4', YEAR_AGO - DAY),
      // Ana wrote again this month, so her old message stays
      message('5', NOW - 10 * DAY),
      message('6', YEAR_AGO - DAY, { senderEmail: null, emailConfirmed: false }),
      message('7', YEAR_AGO - DAY, { senderEmail: 'cy@example.com', retentionHold: true }),
      message('8', NOW - 72 * HOUR, { emailConfirmed: false, retentionHold: true }),
    ])

    expect(await deleteExpiredSubmissions(submissions, NOW)).toBe(3)
    expect(ids(submissions.messages)).toEqual(['2', '4', '5', '7', '8'])
  })

  it.each([
    ['a hold set', { retentionHold: true }],
    ['a confirmation made', { emailConfirmed: true }],
  ])('keeps a message when %s between the check and the delete', async (_, change) => {
    const submissions = inMemorySubmissions(FORMS, [
      message('1', NOW - 49 * HOUR, { emailConfirmed: false }),
      message('2', NOW - 49 * HOUR, { emailConfirmed: false, senderEmail: 'ben@example.com' }),
    ])
    const deleteStillExpired = submissions.deleteStillExpired
    vi.spyOn(submissions, 'deleteStillExpired').mockImplementationOnce(async (asked, now) => {
      // Staff tick "Keep longer", or Ana clicks her link, while the task runs
      Object.assign(submissions.messages[0] ?? {}, change)
      return deleteStillExpired(asked, now)
    })

    expect(await deleteExpiredSubmissions(submissions, NOW)).toBe(1)
    expect(ids(submissions.messages)).toEqual(['1'])
  })

  it('deletes a message stored before #183 after 48 hours, as its form asked for an email', async () => {
    const old = { senderEmail: null, emailConfirmed: null, form: '1' }
    const submissions = inMemorySubmissions(FORMS, [
      message('1', NOW - 49 * HOUR, old),
      message('2', NOW - 47 * HOUR, old),
    ])
    expect(await deleteExpiredSubmissions(submissions, NOW)).toBe(1)
    expect(ids(submissions.messages)).toEqual(['2'])
  })

  it('keeps a message from a form with no email field until 12 months', async () => {
    const submissions = inMemorySubmissions(FORMS, [
      message('1', NOW - 49 * HOUR, { senderEmail: null, emailConfirmed: false, form: '2' }),
    ])
    expect(await deleteExpiredSubmissions(submissions, NOW)).toBe(0)
    expect(submissions.messages).toHaveLength(1)
  })

  it('deletes nothing when nothing is old enough, without looking up forms or recent senders', async () => {
    const submissions = inMemorySubmissions(FORMS, [message('1', NOW - HOUR)])
    const asked = {
      forms: vi.spyOn(submissions, 'formsAskingForEmail'),
      senders: vi.spyOn(submissions, 'sendersSince'),
      delete: vi.spyOn(submissions, 'deleteStillExpired'),
    }
    expect(await deleteExpiredSubmissions(submissions, NOW)).toBe(0)
    expect(submissions.messages).toHaveLength(1)
    for (const spy of Object.values(asked)) expect(spy).not.toHaveBeenCalled()
  })

  it('asks for recent senders from 12 months before now, only when a confirmed sender’s message is that old', async () => {
    const submissions = inMemorySubmissions(FORMS, [message('1', YEAR_AGO - DAY)])
    const sendersSince = vi.spyOn(submissions, 'sendersSince')
    const formsAskingForEmail = vi.spyOn(submissions, 'formsAskingForEmail')
    await deleteExpiredSubmissions(submissions, NOW)
    expect(sendersSince).toHaveBeenCalledExactlyOnceWith(iso(YEAR_AGO))
    // Every message has an address or is confirmed: no form needs reading
    expect(formsAskingForEmail).not.toHaveBeenCalled()
  })
})
