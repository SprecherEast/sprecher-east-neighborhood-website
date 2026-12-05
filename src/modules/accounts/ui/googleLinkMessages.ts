import { message } from '@/platform/lib'
import { FORM_MESSAGES } from '@/platform/ui'

import type { DisconnectGoogleFailure, GoogleCardResult } from '../domain/googleLink'
import { GUARD_MESSAGES } from './guardMessages'

/** What the Google card says about how a connect or disconnect ended: a tone and a fixed text. */
export type LinkNotice = {
  tone: 'success' | 'warning' | 'error'
  text: string
  /** Whether the card offers "Log in again": an old sign-in can only be fixed by logging in */
  logInAgain: boolean
}

/**
 * The fixed message for each way connecting Google from `/account` can end (#1338), and for a
 * disconnect that went through (#1353), never Google's text. An old sign-in is a warning, not an
 * error: the person only needs to log in again.
 */
export const LINK_RESULT_NOTICES: Record<GoogleCardResult, LinkNotice> = {
  linked: { tone: 'success', text: message('accounts.google.linked'), logInAgain: false },
  taken: { tone: 'error', text: message('accounts.google.taken'), logInAgain: false },
  'sign-in-again': {
    tone: 'warning',
    text: message('accounts.google.signInAgain'),
    logInAgain: true,
  },
  failed: { tone: 'error', text: message('accounts.google.failed'), logInAgain: false },
  'too-many': { tone: 'error', text: GUARD_MESSAGES['too-many'], logInAgain: false },
  disconnected: {
    tone: 'success',
    text: message('accounts.google.disconnected'),
    logInAgain: false,
  },
}

/** A `?social=` value from the address as a notice, or null when it isn't one of ours. */
export function parseLinkResult(value: unknown): LinkNotice | null {
  return typeof value === 'string' && Object.hasOwn(LINK_RESULT_NOTICES, value)
    ? LINK_RESULT_NOTICES[value as GoogleCardResult]
    : null
}

/** How a disconnect that didn't go through ended, for the message above its button. */
export type DisconnectGoogleOutcome = DisconnectGoogleFailure | 'offline'

/**
 * The fixed message for each way disconnecting Google can fail (#1353), never the server's text.
 * A disconnect that worked is reported by the page itself, from `?social=disconnected`.
 */
export function toDisconnectGoogleNotice(outcome: DisconnectGoogleOutcome): LinkNotice {
  switch (outcome) {
    case 'sign-in-again':
      return {
        tone: 'warning',
        text: message('accounts.google.disconnectSignInAgain'),
        logInAgain: true,
      }
    case 'offline':
      return { tone: 'error', text: FORM_MESSAGES.offline, logInAgain: false }
    case 'failed':
      return { tone: 'error', text: message('accounts.google.disconnectFailed'), logInAgain: false }
  }
}
