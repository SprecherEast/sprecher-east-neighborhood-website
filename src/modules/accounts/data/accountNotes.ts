import type { EmailSender, OutgoingEmail } from '@/platform/lib'

import type { AccountNotes } from '../domain/ports'
import { toGoogleConnectedEmail, toGoogleDisconnectedEmail } from './googleConnectedEmail'
import { toPasskeyAddedEmail, toPasskeyRemovedEmail } from './passkeyEmail'
import { toPasswordResetNote } from './passwordResetNote'

/**
 * The notes port's adapter (decision 0026 §3.2, #1982): it writes each note, its subject, plain
 * text and HTML, from the message catalog with the pure composers beside it, and sends it through
 * the kernel's Email sender to the one address the use case named. Writing the wording here keeps
 * it out of the core, so another front end or language brings its own. A send that fails rejects,
 * as the sender does. Its contract, `accountNotes.test.ts`, pins every note.
 */
export function accountNotes(emails: EmailSender): AccountNotes {
  const send = (to: string, email: OutgoingEmail) => emails.send({ ...email, to })
  return {
    passkeyAdded: ({ to, label, at }) => send(to, toPasskeyAddedEmail({ label, at })),
    passkeyRemoved: ({ to, label, at }) => send(to, toPasskeyRemovedEmail({ label, at })),
    googleConnected: ({ to, at }) => send(to, toGoogleConnectedEmail({ at })),
    googleDisconnected: ({ to, at }) => send(to, toGoogleDisconnectedEmail({ at })),
    passwordReset: ({ to, at, providers, passkeys }) =>
      send(to, toPasswordResetNote({ at, providers, passkeys })),
  }
}
