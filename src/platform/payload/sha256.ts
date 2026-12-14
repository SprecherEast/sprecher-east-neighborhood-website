import { createHash } from 'node:crypto'

/**
 * The SHA-256 of a value, in hex, for one-time link tokens: a database copy or backup then holds
 * no working link. A plain hash is enough (no salt or slow hash) because the tokens are random,
 * not passwords someone chose. Server code only, so it lives in the adapter kit beside the stores
 * that keep these hashes (`data/` and `cms/`), never in the kernel or a client bundle (#1868).
 */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}
