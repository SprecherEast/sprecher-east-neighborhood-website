import type { Payload } from 'payload'
import { vi } from 'vitest'

import { inMemoryWebRequest } from '@/platform/lib/testing/inMemoryWebRequest'
import {
  bootPayload,
  createAccount,
  type Account,
} from '@/platform/payload/testing/inMemoryPayload'

import type { AccountsAdapter } from '../domain/ports'
import type {
  PasskeyRequestOptions,
  PasskeySignInFailure,
  PasskeySignInValues,
  StartPasskeySignInResult,
} from '../domain/signInWithPasskey'
import type { ActionResult } from '../domain/types'
import { newPasskey, TEST_RELYING_PARTY } from './passkeyFixtures'
import {
  newSoftwareCredential,
  softwareAssertion,
  type SoftwareCredential,
} from './softwareAuthenticator'
import { testAccountId } from './ids'

/**
 * What the passkey sign-in tests against real Payload share (#1315, #1893): the browser's request,
 * the booted site with two accounts, the two use cases bound to the real adapter as the actions
 * bind them, an account that holds a passkey, and the answer a software authenticator gives. The
 * request is the Web request port's in-memory double (#1899). A test file calls `boot()` once and
 * `resetRequest()` before each test.
 */

export const { origin: ORIGIN, id: RP_ID } = TEST_RELYING_PARTY
export const CHALLENGE_COOKIE = 'sprecher-east-passkey-challenge'
export const FAILED = { ok: false, failure: 'failed' }

/** The browser: the headers it sends (`sent`) and the cookies it holds (`jar`). */
export const request = inMemoryWebRequest()

/** The two steps of signing in with a passkey, bound to the real adapter's ports. */
export type BoundFlow = {
  startPasskeySignIn(ip: string | null): Promise<StartPasskeySignInResult>
  finishPasskeySignIn(values: PasskeySignInValues): Promise<ActionResult<PasskeySignInFailure>>
}

export type Site = { payload: Payload; flow: BoundFlow; ada: Account; bob: Account }

/** The real adapter, loaded once Payload booted; `holder` saves through its passkey store. */
let adapter: AccountsAdapter

/** Boots Payload on in-memory SQLite with the switch on, and makes `ada` and `bob`. */
export async function boot(): Promise<Site> {
  vi.stubEnv('PASSKEYS_ENABLED', 'true')
  vi.stubEnv('NEXT_PUBLIC_SERVER_URL', ORIGIN)
  const { payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  adapter = (await import('../data/adapter')).accountsAdapter.on(request)
  const { startPasskeySignIn, finishPasskeySignIn } =
    await import('../application/signInWithPasskey')
  return {
    payload,
    flow: {
      startPasskeySignIn: (ip) => startPasskeySignIn(adapter, new Date(), ip),
      finishPasskeySignIn: (values) => finishPasskeySignIn(adapter, new Date(), values),
    },
    ada: await createAccount(payload, 'guest', 'ada'),
    bob: await createAccount(payload, 'resident', 'bob'),
  }
}

/** A fresh browser, with the switch on. */
export function resetRequest(): void {
  vi.stubEnv('PASSKEYS_ENABLED', 'true')
  vi.stubEnv('NEXT_PUBLIC_SERVER_URL', ORIGIN)
  request.reset()
}

export type Holder = { account: Account; credential: SoftwareCredential; handle: string }

/** An account that holds a passkey, saved through the adapter's store as adding one saves it. */
export async function holder(account: Account): Promise<Holder> {
  const { passkeys } = adapter
  const credential = newSoftwareCredential()
  const handle = await passkeys.userHandleFor(testAccountId(account.id))
  const { credentialId, publicKey } = credential
  const saved = await passkeys.save({
    ...newPasskey(testAccountId(account.id)),
    credentialId,
    publicKey,
  })
  if (saved !== 'saved') throw new Error('The passkey was not saved')
  return { account, credential, handle }
}

/** The sign-in options, as the browser gets them (and its challenge cookie is set). */
export async function start(site: Site): Promise<PasskeyRequestOptions> {
  const result = await site.flow.startPasskeySignIn(null)
  if (!result.ok) throw new Error(`start gave ${result.failure}`)
  return result.options
}

/** The answer the holder's authenticator gives to these options, made on the site's origin. */
export const answerTo = (
  who: Holder,
  options: PasskeyRequestOptions,
  over: Partial<Parameters<typeof softwareAssertion>[0]> = {},
) =>
  softwareAssertion({
    credential: who.credential,
    options,
    origin: ORIGIN,
    rpID: RP_ID,
    userHandle: who.handle,
    ...over,
  })

/** Who Payload's auth says the browser's auth cookie belongs to, sent as a browser sends it. */
export async function whoHolds(site: Site) {
  const cookie = request.jar.get('payload-token')?.value
  if (!cookie) return null
  const { user } = await site.payload.auth({
    headers: new Headers({ cookie: `payload-token=${cookie}`, 'sec-fetch-site': 'same-origin' }),
  })
  return user
}

export type StoredPasskey = { counter: number; lastUsedAt: string | null }

export const storedPasskey = async (site: Site, who: Holder) =>
  (await site.payload.db.findOne({
    collection: 'passkeys',
    where: { credentialId: { equals: who.credential.credentialId } },
  })) as unknown as StoredPasskey

/** A claim in a sign-in token. */
export const claim = (token: string, name: 'exp' | 'sid') =>
  JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'))[name]
