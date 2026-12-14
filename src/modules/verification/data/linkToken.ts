import { randomBytes } from 'node:crypto'

import { sha256Hex } from '@/platform/payload/sha256'

/*
 * The tokens of confirmation links (#183, #1894). Only the Payload store makes them, when it keeps
 * a new link, and it keeps only the hash; the token goes back once, for the email.
 */

/** 32 random bytes in base64url: 43 characters (`domain/tokenFormat.ts`), 256 bits nobody can guess. */
const TOKEN_BYTES = 32

/** A new link's token, for the email, and its hash, the only part the database keeps. */
export function newLinkToken(): { token: string; tokenHash: string } {
  const token = randomBytes(TOKEN_BYTES).toString('base64url')
  return { token, tokenHash: hashLinkToken(token) }
}

/** The SHA-256 of a token, in hex: the database keeps this, never a working link. */
export const hashLinkToken = sha256Hex
