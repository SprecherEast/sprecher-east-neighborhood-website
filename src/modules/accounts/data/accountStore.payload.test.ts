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
 * current browser's auth token, the auth cookie Payload's sign-in sets goes into its jar, and so
 * does a passkey challenge's signed cookie, which a cookie set to expire leaves.
 * Payload's Next.js sign-in helper is replaced by the `login` operation it runs and the cookie it
 * sets. A mailed link is read from the email Payload sends: a reset or a confirmation link, by the
 * page it opens. A passkey is seeded with the store's own save, the one adding a passkey uses, a
 * provider link with the conditional write connecting Google uses, and Google's parked answer with
 * the stored record and signed cookie the sign-in callback writes.
 */

const browsers = vi.hoisted(() => {
  const jars = new Map<string, Map<string, string>>()
  const state = {
    current: 'first',
    jars,
    /** The cookies the current browser holds. */
    jar() {
      const jar = jars.get(state.current) ?? new Map<string, string>()
      jars.set(state.current, jar)
      return jar
    },
  }
  return state
})
const AUTH_COOKIE = vi.hoisted(() => 'payload-token')

vi.mock('next/headers', () => ({
  headers: async () => {
    const token = browsers.jar().get(AUTH_COOKIE)
    // As a header: Payload applies its CSRF rules to a cookie, and the test has no origin
    return new Headers(token ? { authorization: `JWT ${token}` } : {})
  },
  cookies: async () => ({
    get: (name: string) => {
      const value = browsers.jar().get(name)
      return value === undefined ? undefined : { value }
    },
    set: (name: string, value: string, options: { maxAge?: number } = {}) => {
      if (options.maxAge === 0) browsers.jar().delete(name)
      else browsers.jar().set(name, value)
    },
    delete: (cookie: string | { name: string }) =>
      browsers.jar().delete(typeof cookie === 'string' ? cookie : cookie.name),
  }),
}))

let payload: Payload
vi.mock('@payloadcms/next/auth', () => ({
  login: async ({ email, password }: { email: string; password: string }) => {
    const result = await payload.login({ collection: 'users', data: { email, password } })
    if (result.token) browsers.jar().set(AUTH_COOKIE, result.token)
    return result
  },
}))

/** The token in an email's link to `page` (`…/reset-password?token=…`), or null. */
const tokenIn = (html: string, page: string) =>
  new RegExp(`/${page}\\?token=([A-Za-z0-9_-]+)`).exec(html)?.[1] ?? null

async function payloadHarness(): Promise<AccountStoreHarness> {
  payload = (await bootPayload()).payload
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { accounts: store, signUps, sessions, passkeys, challenges, providerLinks, pendingLinks } =
    (await import('./adapter')).accountsAdapter
  const { savePasskey } = await import('./passkeys')
  const { linkSubject } = await import('./socialAccounts')
  const { createPendingLink, savePendingLinkCookie } = await import('./socialLinkRequests')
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
      await payload.delete({ collection: 'passkey-challenges', where: { id: { exists: true } }, overrideAccess: true })
      await payload.delete({ collection: 'social-link-requests', where: { id: { exists: true } }, overrideAccess: true })
      browsers.jars.clear()
      browsers.current = 'first'
      const ids = new Map<string, number>()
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
        ids.set(email, id)
      }
      return {
        store,
        signUps,
        sessions,
        passkeys,
        challenges,
        async addPasskey(account, label) {
          const saved = await savePasskey(newPasskey(account, { label }))
          if (!saved.saved) throw new Error('The passkey was not saved')
          return saved.id
        },
        providerLinks,
        async linkProvider(account, provider, subject) {
          if (!(await linkSubject(account, provider, subject)))
            throw new Error('The link was not stored')
        },
        pendingLinks,
        async parkPendingLink(link, now) {
          const answer = { ...link, emailVerified: true, name: null }
          await savePendingLinkCookie(await createPendingLink(answer, now), now)
        },
        lastResetLink: (email) => mailed.resets.get(email) ?? null,
        lastConfirmationLink: (email) => mailed.confirmations.get(email) ?? null,
        useBrowser: (name) => {
          browsers.current = name
        },
        idOf(email) {
          const id = ids.get(email)
          if (id === undefined) throw new Error(`No seeded account uses ${email}`)
          return id
        },
      }
    },
  }
}

describeAccountStoreContract('the Payload adapter', payloadHarness)
