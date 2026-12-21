import { describe, expect, it } from 'vitest'

import { toPasskeyAddedEmail, toPasskeyRemovedEmail } from './passkeyEmail'
import { toPasskeyLabel } from '../domain/passkeys'

const at = new Date('2026-11-19T23:05:00.000Z')

describe('toPasskeyAddedEmail', () => {
  const email = toPasskeyAddedEmail({ label: 'My phone', at })

  it('names the passkey and the time, in the site’s time zone', () => {
    expect(email.text).toContain('“My phone”')
    expect(email.text).toContain('Nov 19, 2026, 5:05 PM CST')
    expect(email.html).toContain('“My phone”')
  })

  it('tells the person what to do if it wasn’t them, without a link to sign in', () => {
    expect(email.text).toMatch(/Forgot your password\?/)
    expect(email.text).toMatch(/remove the passkey/)
    for (const part of [email.subject, email.text, email.html]) {
      expect(part).not.toMatch(/https?:|www\.|href=|@/i)
    }
  })

  it('keeps to the email length limits of the brand voice', () => {
    expect(email.subject.length).toBeLessThan(50)
    expect(email.text.split(/\s+/).length).toBeLessThanOrEqual(120)
  })

  it('never puts the label in the subject, and escapes it in the HTML', () => {
    const tricky = toPasskeyAddedEmail({ label: '<b>Phone</b> & "co"', at })
    expect(tricky.subject).toBe(email.subject)
    expect(tricky.html).not.toContain('<b>Phone</b>')
    expect(tricky.html).toContain('&lt;b&gt;Phone&lt;/b&gt;')
  })

  it.each([
    'sprecher-east-help.com to undo this',
    'you@help.example',
    'https://help.example/undo',
    'www.help.example',
    'help.example',
  ])('has no link or address, whatever label the neighbor typed (%s)', (typed) => {
    const note = toPasskeyAddedEmail({ label: toPasskeyLabel(typed), at })
    for (const part of [note.text, note.html]) {
      expect(part).not.toMatch(/https?:|www\.|href=|@|\b[a-z0-9-]+\.(com|org|net|example|io)\b/i)
    }
    expect(note.text).toContain('Its name: “')
    expect(note.text).toContain('Nov 19, 2026, 5:05 PM CST')
  })
})

describe('toPasskeyRemovedEmail', () => {
  const email = toPasskeyRemovedEmail({ label: 'My phone', at })

  it('names the passkey and the time, in the site’s time zone', () => {
    expect(email.subject).toBe('A passkey was removed from your account')
    expect(email.text).toContain('“My phone”')
    expect(email.text).toContain('Nov 19, 2026, 5:05 PM CST')
    expect(email.html).toContain('“My phone”')
  })

  it('says what to do if it wasn’t them, without a link or an address', () => {
    expect(email.text).toMatch(/Forgot your password\?/)
    expect(email.text).toMatch(/contact form/)
    for (const part of [email.subject, email.text, email.html]) {
      expect(part).not.toMatch(/https?:|www\.|href=|@/i)
    }
  })

  it('keeps to the email length limits of the brand voice', () => {
    expect(email.subject.length).toBeLessThan(50)
    expect(email.text.split(/\s+/).length).toBeLessThanOrEqual(120)
  })

  it('never puts the label in the subject, and escapes it in the HTML', () => {
    const tricky = toPasskeyRemovedEmail({ label: '<b>Phone</b> & "co"', at })
    expect(tricky.subject).toBe(email.subject)
    expect(tricky.html).not.toContain('<b>Phone</b>')
    expect(tricky.html).toContain('&lt;b&gt;Phone&lt;/b&gt;')
  })
})
