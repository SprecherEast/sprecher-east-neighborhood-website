import { createLocalReq, type Payload } from 'payload'
import type { WebRequest } from '@/platform/lib'
import { inMemoryWebRequest, type InMemoryWebRequest } from '@/platform/lib/testing/inMemoryWebRequest'
import { bootPayload } from '@/platform/payload/testing/inMemoryPayload'

import {
  describeAccountStoreContract,
  type AccountStoreHarness,
} from '../testing/accountStoreContract'
import { newPasskey } from '../testing/passkeyFixtures'
import { testAccountId } from '../testing/ids'
import type { AccountId } from '../domain/ids'

/**
 * The Payload adapter against the Accounts storage port's contract, on in-memory SQLite. The
 * adapter is given the Web request port's in-memory double, one browser for each person: the
 * request carries the current browser's auth token, the auth cookie a sign-in sets goes into its
 * jar, and so does a passkey challenge's signed cookie, which a cookie set to expire leaves.
 * A mailed link is read from the email Payload sends: a reset or a confirmation link, by the
 * page it opens. A passkey is seeded with the store's own save, the one adding a passkey uses, and
 * a provider link with the conditional write connecting Google uses. Google's parked answer and a
 * started sign-in are signed cookies in the current browser's jar, as the passkey challenge is.
 * The CMS hooks' and retention tasks' checks and clean-up run inside a request of their own, as a
 * hook's or a task's do.
 */

/** One in-memory browser for each name, so a test can switch between people. */
const browsers = new Map<string, InMemoryWebRequest>()
let current = 'first'
const browser = () => {
  const found = browsers.get(current) ?? inMemoryWebRequest()
  browsers.set(current, found)
  return found
}

/**
 * The request the current browser sends. Its auth token goes as a header: Payload applies its
 * CSRF rules to a cookie, and the test has no origin.
 */
const web: WebRequest = {
  async headers() {
    const token = await browser().cookies.get('payload-token')
    return new Headers(token ? { authorization: `JWT ${token}` } : {})
  },
  cookies: {
    get: (name) => browser().cookies.get(name),
    set: (name, value, flags) => browser().cookies.set(name, value, flags),
    clear: (name, scope) => browser().cookies.clear(name, scope),
  },
}

let payload: Payload

/** The token in an email's link to `page` (`…/reset-password?token=…`), or null. */
const tokenIn = (html: string, page: string) =>
  new RegExp(`/${page}\\?token=([A-Za-z0-9_-]+)`).exec(html)?.[1] ?? null

async function payloadHarness(): Promise<AccountStoreHarness> {
  payload = (await bootPayload()).payload
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { accountsAdapter } = await import('./adapter')
  const adapter = accountsAdapter.on(web)
  // The CMS hooks' and retention tasks' checks and clean-up, inside a request of their own
  const housekeeping = accountsAdapter.housekeepingFor(await createLocalReq({}, payload))
  const { accounts: store, signUps, sessions, passkeys, challenges } = adapter
  const { providerLinks, pendingLinks, signInFlows } = adapter
  const { savePasskey } = await import('./passkeys')
  const { linkSubject } = await import('./socialAccounts')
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
      browsers.clear()
      current = 'first'
      const ids = new Map<string, AccountId>()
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
        ids.set(email, testAccountId(id))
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
        signInFlows,
        housekeeping,
        lastResetLink: (email) => mailed.resets.get(email) ?? null,
        lastConfirmationLink: (email) => mailed.confirmations.get(email) ?? null,
        useBrowser: (name) => {
          current = name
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
