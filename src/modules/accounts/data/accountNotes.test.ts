import { describe, expect, it } from 'vitest'

import { recordingEmailSender } from '@/platform/lib/testing/recordingEmailSender'

import { toGoogleConnectedEmail, toGoogleDisconnectedEmail } from '../domain/googleConnectedEmail'
import { toPasskeyAddedEmail, toPasskeyRemovedEmail } from '../domain/passkeyEmail'
import { toPasswordResetNote, type ResetNotePasskey } from '../domain/passwordResetNote'
import type { SocialProvider } from '../domain/socialSignIn'

/*
 * The notes Accounts mails to an account's own address, pinned character for character (#1982):
 * each subject, the plain text and the HTML, as `main` sent them before their wording left the
 * core. The layout below is written out by hand, not built with the kernel's helper, so a change
 * to any sentence, its order, the escaping or the layout fails here.
 */

// Builds the notes on `main`'s composers, as the adapter will (step one of #1982)
const notesOn = (sender: ReturnType<typeof recordingEmailSender>) => ({
  passkeyAdded: ({ to, label, at }: { to: string; label: string; at: Date }) =>
    sender.send({ ...toPasskeyAddedEmail({ label, at }), to }),
  passkeyRemoved: ({ to, label, at }: { to: string; label: string; at: Date }) =>
    sender.send({ ...toPasskeyRemovedEmail({ label, at }), to }),
  googleConnected: ({ to, at }: { to: string; at: Date }) =>
    sender.send({ ...toGoogleConnectedEmail({ at }), to }),
  googleDisconnected: ({ to, at }: { to: string; at: Date }) =>
    sender.send({ ...toGoogleDisconnectedEmail({ at }), to }),
  passwordReset: (note: {
    to: string
    at: Date
    providers: readonly SocialProvider[]
    passkeys: readonly ResetNotePasskey[]
  }) => sender.send({ ...toPasswordResetNote(note), to: note.to }),
})

const TO = 'ada@example.com'
const AT = new Date('2026-11-19T23:05:00.000Z')
const WHEN = 'Nov 19, 2026, 5:05 PM CST'

/** The kernel's email layout, written out: each paragraph, then the site's line. */
const layout = (...paragraphs: string[]) =>
  '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;max-width:560px">' +
  paragraphs.map((p) => `<p style="margin:0 0 16px">${p}</p>`).join('') +
  '<p style="margin:24px 0 0;font-size:13px">Sprecher East, an unofficial, AI-assisted neighborhood website.</p></div>'

/** The plain text: the same paragraphs, a blank line between, ending with a line break. */
const plain = (...paragraphs: string[]) => `${paragraphs.join('\n\n')}\n`

const NOT_YOU_TELL_US =
  'If it wasn’t you, choose “Forgot your password?” on the log in page to set a new password, then tell us through the contact form.'

/** The one email the note sent, after checking it went to the account's own address only. */
async function sentBy(send: (notes: ReturnType<typeof notesOn>) => Promise<void>) {
  const sender = recordingEmailSender()
  await send(notesOn(sender))
  expect(sender.sent).toHaveLength(1)
  const [{ to, ...email }] = sender.sent
  expect(to).toBe(TO)
  return email
}

describe('the account notes, as residents read them', () => {
  it('a passkey was added: its name, the time, what to do, and no link', async () => {
    const paragraphs = [
      `A passkey was added to your Sprecher East account on ${WHEN}.`,
      'Its name: “Kitchen tablet”. If that was you, there’s nothing more to do.',
      'If it wasn’t you, choose “Forgot your password?” on the log in page to set a new password. Then remove the passkey on your account page.',
    ]
    expect(
      await sentBy((notes) => notes.passkeyAdded({ to: TO, label: 'Kitchen tablet', at: AT })),
    ).toEqual({
      subject: 'A passkey was added to your account',
      text: plain(...paragraphs),
      html: layout(...paragraphs),
    })
  })

  it('a passkey was removed: its name, the time, what to do, and no link', async () => {
    const paragraphs = [
      `A passkey was removed from your Sprecher East account on ${WHEN}.`,
      'Its name: “Kitchen tablet”. If you removed it, or asked us to, there’s nothing more to do.',
      NOT_YOU_TELL_US,
    ]
    expect(
      await sentBy((notes) => notes.passkeyRemoved({ to: TO, label: 'Kitchen tablet', at: AT })),
    ).toEqual({
      subject: 'A passkey was removed from your account',
      text: plain(...paragraphs),
      html: layout(...paragraphs),
    })
  })

  it('Google was connected: the time, what to do, and no link', async () => {
    const paragraphs = [
      `Google was connected to your Sprecher East account on ${WHEN}.`,
      'If that was you, there’s nothing more to do.',
      'If it wasn’t you, choose “Forgot your password?” on the log in page to set a new password, then disconnect Google on your account page.',
    ]
    expect(await sentBy((notes) => notes.googleConnected({ to: TO, at: AT }))).toEqual({
      subject: 'Google was connected to your account',
      text: plain(...paragraphs),
      html: layout(...paragraphs),
    })
  })

  it('Google was disconnected: the time, what to do, and no link', async () => {
    const paragraphs = [
      `Google was disconnected from your Sprecher East account on ${WHEN}. You can no longer log in with Google.`,
      'If that was you, there’s nothing more to do. You can connect it again any time.',
      NOT_YOU_TELL_US,
    ]
    expect(await sentBy((notes) => notes.googleDisconnected({ to: TO, at: AT }))).toEqual({
      subject: 'Google was disconnected from your account',
      text: plain(...paragraphs),
      html: layout(...paragraphs),
    })
  })

  const RESET_INTRO = `The password of your Sprecher East account was reset on ${WHEN}, and every device was logged out.`
  const RESET_OUTRO =
    'If you don’t recognize one, or you didn’t reset your password, please tell us through the contact form. You can also log in and remove a way in on your account page.'

  it('the password was reset, with nothing else that logs in', async () => {
    const paragraphs = [RESET_INTRO, 'Only your new password can log in now.', RESET_OUTRO]
    expect(
      await sentBy((notes) => notes.passwordReset({ to: TO, at: AT, providers: [], passkeys: [] })),
    ).toEqual({
      subject: 'Your password was reset',
      text: plain(...paragraphs),
      html: layout(...paragraphs),
    })
  })

  it('the password was reset, listing Google and each passkey with its day, in the site’s zone', async () => {
    const paragraphs = [
      RESET_INTRO,
      'Besides your new password, these can still log in:',
      'Google',
      'Passkey “Kitchen tablet”, added Jul 4, 2026',
      // 03:00 UTC on Nov 20 is still Nov 19 in Madison
      'Passkey “Work key”, added Nov 19, 2026',
      RESET_OUTRO,
    ]
    const passkeys = [
      { label: 'Kitchen tablet', addedAt: new Date('2026-07-04T17:30:00.000Z') },
      { label: 'Work key', addedAt: new Date('2026-11-20T03:00:00.000Z') },
    ]
    expect(
      await sentBy((notes) =>
        notes.passwordReset({ to: TO, at: AT, providers: ['google'], passkeys }),
      ),
    ).toEqual({
      subject: 'Your password was reset',
      text: plain(...paragraphs),
      html: layout(...paragraphs),
    })
  })

  it('escapes a label in the HTML and keeps it as typed in the plain text', async () => {
    const email = await sentBy((notes) =>
      notes.passkeyRemoved({ to: TO, label: 'Tom’s "phone" & <key>', at: AT }),
    )
    expect(email.text).toContain('Its name: “Tom’s "phone" & <key>”.')
    expect(email.html).toContain('Its name: “Tom’s &quot;phone&quot; &amp; &lt;key&gt;”.')
  })

  it('rejects when the sender fails, so the caller logs it', async () => {
    const sender = recordingEmailSender()
    sender.failNext(new Error('smtp down'))
    await expect(notesOn(sender).googleConnected({ to: TO, at: AT })).rejects.toThrow('smtp down')
    expect(sender.sent).toEqual([])
  })
})
