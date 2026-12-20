import { afterEach, describe, expect, it, vi } from 'vitest'

import { RESET_LINK_LIFETIME_MS } from '../domain/linkLifetimes'
import { accountLinkEmails, linkEmails } from './linkEmails'

/*
 * The two emails Payload sends with a token it made, the reset link and the account confirmation
 * (#2107), pinned character for character, their subject, plain text, HTML, button and link, as
 * `main` sent them before their wording left the core. The layout is written out by hand, not
 * built with the kernel's helper, so a change to any sentence, the button, the link, the escaping
 * or the layout fails here.
 */

const SITE = 'https://sprechereast.com'
const TOKEN = '0123456789abcdef0123456789abcdef01234567'

const emails = accountLinkEmails(() => SITE)

/** The kernel's email layout, written out: the paragraphs, the button, then the site's line. */
const layout = (paragraphs: string[], button: { label: string; href: string }) =>
  '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;max-width:560px">' +
  paragraphs.map((p) => `<p style="margin:0 0 16px">${p}</p>`).join('') +
  `<p style="margin:24px 0"><a href="${button.href}" style="background:#42755e;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${button.label}</a></p>` +
  '<p style="margin:24px 0 0;font-size:13px">Sprecher East, an unofficial, AI-assisted neighborhood website.</p></div>'

/** The plain text: the same paragraphs, a blank line between, ending with a line break. */
const plain = (...paragraphs: string[]) => `${paragraphs.join('\n\n')}\n`

describe('the emails Payload sends with its token, as residents read them', () => {
  it('the reset email: a link to the site’s reset page that works once, for one hour', () => {
    const link = `${SITE}/reset-password?token=${TOKEN}`
    const intro =
      'Someone asked to reset the password of the Sprecher East account that uses this email. If it was you, choose a new password:'
    const outro =
      'The link works once, for one hour. If you didn’t ask for this, ignore this email: your password stays the same.'
    expect(emails.reset(TOKEN)).toEqual({
      subject: 'Reset your Sprecher East password',
      text: plain(intro, link, outro),
      html: layout([intro, link, outro], { label: 'Choose a new password', href: link }),
    })
  })

  it('the confirmation email: a link to the site’s verify page that finishes the account', () => {
    const link = `${SITE}/verify-account?token=${TOKEN}`
    const intro =
      'Someone used this email to create a Sprecher East account. If it was you, confirm your email to finish it:'
    const outro =
      'Then log in with the password you chose. If you didn’t ask for an account, ignore this email: the account can’t be used without this link.'
    expect(emails.confirm(TOKEN)).toEqual({
      subject: 'Confirm your email to finish your Sprecher East account',
      text: plain(intro, link, outro),
      html: layout([intro, link, outro], { label: 'Confirm my email', href: link }),
    })
  })

  it.each(['reset', 'confirm'] as const)(
    'the %s link encodes the token, so it can add no parameter, and names no other page',
    (email) => {
      const { text, html } = emails[email]('a&b=c"<x>')
      const page = email === 'reset' ? 'reset-password' : 'verify-account'
      const link = `${SITE}/${page}?token=a%26b%3Dc%22%3Cx%3E`
      expect(text).toContain(`\n\n${link}\n\n`)
      expect(html).toContain(`href="${link}"`)
      expect(html).not.toContain('/admin')
    },
  )

  it('says "for one hour" only while a reset link lives exactly an hour', () => {
    // The catalog keeps this one written-out duration (#2107): a new lifetime changes the sentence
    expect(RESET_LINK_LIFETIME_MS).toBe(60 * 60 * 1000)
    expect(emails.reset(TOKEN).text).toContain('The link works once, for one hour.')
  })
})

describe('the link emails the site sends', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('link to the configured site address, read for each email', () => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.com')
    expect(linkEmails.reset(TOKEN).html).toContain(`href="${SITE}/reset-password?token=${TOKEN}"`)
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://preview.example.org')
    expect(linkEmails.confirm(TOKEN).text).toContain(
      `https://preview.example.org/verify-account?token=${TOKEN}`,
    )
  })
})
