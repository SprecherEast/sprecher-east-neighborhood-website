import { describe, expect, it } from 'vitest'

import { toGoogleConnectedEmail, toGoogleDisconnectedEmail } from './googleConnectedEmail'

const at = new Date('2026-11-20T23:05:00.000Z')
const connected = toGoogleConnectedEmail({ at })
const disconnected = toGoogleDisconnectedEmail({ at })

describe.each([
  ['toGoogleConnectedEmail', connected],
  ['toGoogleDisconnectedEmail', disconnected],
])('%s', (_name, email) => {
  it('names the time, in the site’s time zone', () => {
    expect(email.text).toContain('Nov 20, 2026, 5:05 PM CST')
    expect(email.html).toContain('Nov 20, 2026, 5:05 PM CST')
  })

  it('tells the person what to do if it wasn’t them, with no link or address to sign in', () => {
    expect(email.text).toMatch(/Forgot your password\?/)
    expect(email.text).toMatch(/contact form|account page/)
    for (const part of [email.subject, email.text, email.html]) {
      expect(part).not.toMatch(/https?:|www\.|href=|@/i)
    }
  })

  it('keeps to the email length limits of the brand voice', () => {
    expect(email.subject.length).toBeLessThan(50)
    expect(email.text.split(/\s+/).length).toBeLessThanOrEqual(120)
  })
})

describe('the connected note (#1353)', () => {
  it('says Google can be disconnected on the account page, now that it can', () => {
    expect(connected.text).toMatch(/disconnect Google on your account page/)
  })
})

describe('the disconnected note (#1353)', () => {
  it('says Google no longer logs in to the account', () => {
    expect(disconnected.subject).toBe('Google was disconnected from your account')
    expect(disconnected.text).toMatch(/Google was disconnected from your Sprecher East account/)
    expect(disconnected.text).toMatch(/You can no longer log in with Google\./)
  })
})
