import type { Payload } from 'payload'
import { vi } from 'vitest'

import { bootPayload } from '@/platform/payload/testing/inMemoryPayload'

import {
  describeAccountStoreContract,
  type AccountStoreHarness,
} from '../testing/accountStoreContract'
import { newPasskey } from '../testing/passkeyFixtures'

/**
 * The Payload adapter against the Accounts storage port's contract, on in-memory SQLite. Only
 * Next's request APIs are replaced, by a cookie jar for each browser: the request carries the
 * current browser's auth token, and the auth cookie Payload's sign-in sets goes into its jar.
 * Payload's Next.js sign-in helper is replaced by the `login` operation it runs and the cookie it
 * sets. A mailed link is read from the email Payload sends: a reset or a confirmation link, by the
 * page it opens. A passkey is seeded with the store's own save, the one adding a passkey uses.
 */

const AUTH_COOKIE = 'payload-token'
const browsers = vi.hoisted(() => ({ current: 'first', tokens: new Map<string, string>() }))

vi.mock('next/headers', () => ({
  headers: async () => {
    const token = browsers.tokens.get(browsers.current)
    // As a header: Payload applies its CSRF rules to a cookie, and the test has no origin
    return new Headers(token ? { authorization: `JWT ${token}` } : {})
  },
  cookies: async () => ({
    get: (name: string) =>
      name === AUTH_COOKIE ? { value: browsers.tokens.get(browsers.current) } : undefined,
    set: (name: string, value: string) => {
      if (name === AUTH_COOKIE) browsers.tokens.set(browsers.current, value)
    },
    delete: () => browsers.tokens.delete(browsers.current),
  }),
}))

let payload: Payload
vi.mock('@payloadcms/next/auth', () => ({
  login: async ({ email, password }: { email: string; password: string }) => {
    const result = await payload.login({ collection: 'users', data: { email, password } })
    if (result.token) browsers.tokens.set(browsers.current, result.token)
    return result
  },
}))

/** The token in an email's link to `page` (`…/reset-password?token=…`), or null. */
const tokenIn = (html: string, page: string) =>
  new RegExp(`/${page}\\?token=([A-Za-z0-9_-]+)`).exec(html)?.[1] ?? null

async function payloadHarness(): Promise<AccountStoreHarness> {
  payload = (await bootPayload()).payload
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { accounts: store, signUps, sessions, passkeys } = (await import('./adapter'))
    .accountsAdapter
  const { savePasskey } = await import('./passkeys')
  const mailed = { resets: new Map<string, string>(), confirmations: new Map<string, string>() }
  // Payload's own emails go through the email adapter, the site's through `sendEmail`
  const capture = (async ({ to, html }: { to: string; html: string }) => {
    const reset = tokenIn(html, 'reset-password')
    if (reset) mailed.resets.set(to, reset)
    const confirmation = tokenIn(html, 'verify-account')
    if (confirmation) mailed.confirmations.set(to, confirmation)
  }) as never
  payload.email.sendEmail = capture
  payload.sendEmail = capture

  return {
    async seed(accounts) {
      await payload.delete({ collection: 'users', where: { id: { exists: true } }, overrideAccess: true })
      await payload.delete({ collection: 'passkeys', where: { id: { exists: true } }, overrideAccess: true })
      mailed.resets.clear()
      mailed.confirmations.clear()
      browsers.tokens.clear()
      browsers.current = 'first'
      for (const { email, password, confirmed = true, name, role = 'guest' } of accounts) {
        const { id } = await payload.create({
          collection: 'users',
          data: { email, password, name, role },
          disableVerificationEmail: true,
          overrideAccess: true,
        })
        // The role again: the first account on an empty database is made an admin
        // (`cms/firstAccountIsAdmin.ts`)
        await payload.db.updateOne({ collection: 'users', id, data: { _verified: confirmed, role } })
      }
      return {
        store,
        signUps,
        sessions,
        passkeys,
        async addPasskey(account, label) {
          const saved = await savePasskey(newPasskey(account, { label }))
          if (!saved.saved) throw new Error('The passkey was not saved')
          return saved.id
        },
        lastResetLink: (email) => mailed.resets.get(email) ?? null,
        lastConfirmationLink: (email) => mailed.confirmations.get(email) ?? null,
        useBrowser: (name) => {
          browsers.current = name
        },
      }
    },
  }
}

describeAccountStoreContract('the Payload adapter', payloadHarness)
