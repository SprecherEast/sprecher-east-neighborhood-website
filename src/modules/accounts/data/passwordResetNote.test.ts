import { describe, expect, it } from 'vitest'

import { MAX_PASSKEYS_PER_ACCOUNT, PASSKEY_LABEL_MAX_LENGTH } from '../domain/passkeys'
import { toPasswordResetNote } from './passwordResetNote'

// The note after a password reset (#1353, decision 0020): what can still log in, so the owner can
// spot a Google login or passkey someone else added with a stolen password.

const at = new Date('2026-12-05T17:30:00.000Z')
const phone = { label: 'My phone', addedAt: new Date('2026-11-01T15:00:00.000Z') }
const key = { label: 'Desk key', addedAt: new Date('2026-11-20T15:00:00.000Z') }

describe('toPasswordResetNote', () => {
  it('names the time and says every device was logged out', () => {
    const email = toPasswordResetNote({ at, providers: [], passkeys: [] })
    expect(email.subject).toBe('Your password was reset')
    expect(email.text).toContain('Dec 5, 2026, 11:30 AM CST')
    expect(email.text).toMatch(/every device was logged out/)
  })

  it('says only the new password logs in when nothing else is on the account', () => {
    const email = toPasswordResetNote({ at, providers: [], passkeys: [] })
    expect(email.text).toMatch(/Only your new password can log in/)
    expect(email.text).not.toMatch(/Google|Passkey/)
  })

  it('lists each provider and each passkey, by name and day added, one to a line', () => {
    const email = toPasswordResetNote({ at, providers: ['google'], passkeys: [phone, key] })
    expect(email.text).toMatch(/these can still log in/)
    const lines = email.text.split('\n')
    expect(lines).toContain('Google')
    expect(lines).toContain('Passkey “My phone”, added Nov 1, 2026')
    expect(lines).toContain('Passkey “Desk key”, added Nov 20, 2026')
    expect(email.html).toContain('Passkey “My phone”, added Nov 1, 2026')
  })

  it('says what to do about one they don’t recognize, and if the reset wasn’t theirs', () => {
    const email = toPasswordResetNote({ at, providers: ['google'], passkeys: [] })
    expect(email.text).toMatch(/don’t recognize one, or you didn’t reset your password/)
    expect(email.text).toMatch(/contact form/)
    expect(email.text).toMatch(/remove a way in on your account page/)
  })

  it('holds no link or address', () => {
    const email = toPasswordResetNote({ at, providers: ['google'], passkeys: [phone] })
    for (const part of [email.subject, email.text, email.html]) {
      expect(part).not.toMatch(/https?:|www\.|href=|@/i)
    }
  })

  it('escapes a passkey name in the HTML', () => {
    const email = toPasswordResetNote({
      at,
      providers: [],
      passkeys: [{ label: '<b>x</b>', addedAt: phone.addedAt }],
    })
    expect(email.html).not.toContain('<b>x</b>')
  })

  it('keeps to the email length limits of the brand voice', () => {
    const email = toPasswordResetNote({ at, providers: ['google'], passkeys: [phone, key] })
    expect(email.subject.length).toBeLessThan(50)
    expect(email.text.split(/\s+/).length).toBeLessThanOrEqual(120)
  })

  it('keeps the fixed text within the limit with a full list, and lists every passkey', () => {
    const label = 'A very long passkey name that fills the whole sixty letters'
    const passkeys = Array.from({ length: MAX_PASSKEYS_PER_ACCOUNT }, (_, index) => ({
      label: `${label.slice(0, PASSKEY_LABEL_MAX_LENGTH - 3)} ${index}`,
      addedAt: phone.addedAt,
    }))
    const email = toPasswordResetNote({ at, providers: ['google'], passkeys })
    const lines = email.text.split('\n').filter(Boolean)
    expect(lines.filter((line) => line.startsWith('Passkey “'))).toHaveLength(passkeys.length)
    const fixed = lines.filter((line) => line !== 'Google' && !line.startsWith('Passkey “'))
    expect(fixed.join(' ').split(/\s+/).length).toBeLessThanOrEqual(120)
  })
})
