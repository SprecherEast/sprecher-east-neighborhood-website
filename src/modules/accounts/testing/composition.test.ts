import { describe, expect, it, vi } from 'vitest'

import { nextWebRequest } from '@/platform/service/next'

import { PENDING_LINK_TTL_MS } from '../domain/googleLink'

import { ADA, EDITH, signInAs } from './contract/fixtures'
import { GOOGLE, googleAnswerFor, newGoogleSubject, switchGoogleOn } from './googleFixtures'
import type { InMemoryAccountStore } from './inMemoryAccountStore'
import { newCredentialId, newPasskey, TEST_RELYING_PARTY } from './passkeyFixtures'
import type { RecordingAccountNotes } from './recordingAccountNotes'
import type { ScriptedPasskeyCeremony } from './scriptedPasskeyCeremony'

/**
 * The composition root binds the adapters. The Next.js background tasks adapter (#1835): the
 * provider sign-in's finish, which connects Google and sends its note after the answer, gets it
 * from `server.ts`; the route passes only what the request holds. The storage adapter (#1838):
 * `actions.ts` hands the four password flows, sign-up (#1884) and confirming from a link (#1886)
 * the store `data/adapter.ts` exports, here the in-memory one, so every answer below comes from it,
 * and `server.ts` reads a confirmation link's status from the same store. The sessions (#1888):
 * `server.ts` answers who is signed in and gates pages from the adapter's sessions, and
 * `actions.ts` signs out through them and gives staff the adapter's admin address. The passkeys
 * (#1890): `server.ts` lists the account's own from the adapter's passkeys, and `actions.ts`
 * removes one through them, the sessions and the adapter's mail. Adding one (#1891): `server.ts`
 * says whether passkeys are on from the adapter's relying party, and `actions.ts` asks for the
 * options and adds the passkey through the adapter's passkeys, challenges, ceremony and sessions.
 * Signing in with one (#1893): `actions.ts` asks for the options and signs the passkey's owner in
 * through the adapter's challenges, ceremony, passkeys, store of accounts and sessions. Google's
 * card (#1895): `server.ts` reads whether the account has Google from the adapter's provider links,
 * and `actions.ts` disconnects it through them, the sessions and the adapter's mail. Connecting
 * Google (#1896): `server.ts` asks the adapter's pending links whether the password step is open,
 * and `actions.ts` connects through those, the store of accounts and the sessions. Signing in with
 * Google (#1898): `server.ts` hands the provider sign-in the adapter's ports with the time, the
 * keys and the site's address (`server.socialSignIn.test.ts`, #1904). The request (#1899): both
 * bind the adapter to the Next.js web request, so it reads this request's cookies.
 */

vi.mock('@payload-config', () => ({ default: {} }))

// Where the adapter says its admin opens: not the real one, so the header's link is the adapter's
const ADMIN_PATH = vi.hoisted(() => '/store-admin')
const answered = vi.hoisted(() => [] as Array<() => unknown>)
// Every request the adapter was bound to
const boundTo = vi.hoisted(() => [] as unknown[])
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/server', () => ({ after: (task: () => unknown) => answered.push(task) }))
vi.mock('../data/adapter', async () => {
  const { inMemoryAccountStore } = await import('./inMemoryAccountStore')
  const { inMemoryAgentAccounts } = await import('./inMemoryAgentAccounts')
  const { recordingAccountNotes } = await import('./recordingAccountNotes')
  const { ADA, EDITH } = await import('./contract/fixtures')
  const { TEST_RELYING_PARTY } = await import('./passkeyFixtures')
  const { scriptedPasskeyCeremony } = await import('./scriptedPasskeyCeremony')
  const { scriptedSignInProviders } = await import('./scriptedSignInProviders')
  const accounts = inMemoryAccountStore([ADA, EDITH])
  const { signUps, sessions, passkeys, challenges, providerLinks, pendingLinks, signInFlows } =
    accounts
  const notes = recordingAccountNotes()
  const stores = {
    accounts,
    signUps,
    sessions,
    passkeys,
    challenges,
    ceremony: scriptedPasskeyCeremony(),
    relyingParty: () => TEST_RELYING_PARTY,
    providerLinks,
    pendingLinks,
    providers: scriptedSignInProviders(),
    signInFlows,
    notes,
    agentAccounts: inMemoryAgentAccounts([{ id: '9', name: 'scout', isAgent: true }]),
    adminPath: ADMIN_PATH,
  }
  return {
    accountsAdapter: {
      on: (request: unknown) => {
        boundTo.push(request)
        return stores
      },
    },
  }
})

const server = await import('../server')
const { getVerificationLinkStatus } = server
const actions = await import('../actions')
// The fakes the adapter was replaced with, to read the links and notes they mailed
// What server.ts and actions.ts bound the adapter to as they loaded
const boundByModules = [...boundTo]
const adapter = (await import('../data/adapter')).accountsAdapter.on(nextWebRequest)
const accounts = adapter.accounts as InMemoryAccountStore
const notes = adapter.notes as RecordingAccountNotes
const ceremony = adapter.ceremony as ScriptedPasskeyCeremony

describe('the request', () => {
  it('binds the adapter to the Next.js web request, in server.ts and actions.ts alike', () => {
    expect(boundByModules).toEqual([nextWebRequest, nextWebRequest])
  })
})

describe('the agent accounts', () => {
  it('are the adapter’s, as server.ts hands them to the app shell (#1928)', async () => {
    expect(await server.agentAccounts.find('9')).toEqual({ id: '9', name: 'scout', isAgent: true })
    expect(await server.agentAccounts.find('10')).toBeNull()
  })
})

describe('actions.ts', () => {
  const NEW = 'a-brand-new-password-1'
  const twice = { newPassword: NEW, confirmPassword: NEW }

  it('runs the password flows on the adapter’s store of accounts', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '')
    expect(await actions.forgotPassword({ email: ADA.email })).toEqual({ ok: true })
    for (const task of answered.splice(0)) await task()
    const token = accounts.lastResetLink(ADA.email) ?? ''
    expect(await actions.resetPassword({ token, ...twice })).toEqual({ ok: true })

    expect(await actions.signIn({ email: ADA.email, password: NEW })).toEqual({ ok: true })
    const change = { currentPassword: NEW, newPassword: ADA.password }
    expect(await actions.changePassword({ ...change, confirmPassword: ADA.password })).toEqual({
      ok: true,
    })
    expect(await actions.signIn({ email: ADA.email, password: ADA.password })).toEqual({ ok: true })
  })

  it('runs sign-up on the adapter’s sign-ups', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '')
    const email = 'newcomer@example.com'
    const values = { name: 'New Neighbor', email, ...twice }

    expect(await actions.signUp(values)).toEqual({ ok: true })

    expect(accounts.signUps.lastConfirmationLink(email)).not.toBeNull()
    expect(await actions.signIn({ email, password: NEW })).toEqual({
      ok: false,
      failure: 'wrong-credentials',
    })
  })

  it('confirms an account from its link on the adapter’s sign-ups, which server.ts reads', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '')
    const email = 'next-door@example.com'
    expect(await actions.signUp({ name: 'Next Door', email, ...twice })).toEqual({ ok: true })
    const token = accounts.signUps.lastConfirmationLink(email) ?? ''

    expect(await getVerificationLinkStatus(token)).toBe('pending')
    expect(await actions.verifyAccount({ token })).toEqual({ ok: true })

    expect(await getVerificationLinkStatus(token)).toBe('already-verified')
    expect(await actions.signIn({ email, password: NEW })).toEqual({ ok: true })
  })
})

describe('the sessions', () => {
  it('answers who is signed in, gates pages and signs out through the adapter’s sessions', async () => {
    await actions.signOut()
    expect(await server.getCurrentUser()).toBeNull()
    expect(await actions.getSignedInAccount()).toBeNull()
    await expect(server.requireUser()).rejects.toThrow('NEXT_REDIRECT')

    const { email, password } = EDITH
    expect(await actions.signIn({ email, password })).toEqual({ ok: true })

    expect(await server.requireRole('admin', 'editor')).toMatchObject({ email, role: 'editor' })
    await expect(server.requireRole('admin')).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404')
    expect(await actions.getSignedInAccount()).toEqual({
      name: EDITH.name,
      staff: true,
      adminPath: ADMIN_PATH,
    })

    await actions.signOut()
    expect(await server.getCurrentUser()).toBeNull()
  })
})

describe('the passkeys', () => {
  it('lists and removes the signed-in account’s own passkey through the adapter, mailing its note', async () => {
    const { sessions, useBrowser } = accounts
    const ada = await signInAs({ store: accounts, sessions, useBrowser }, 'first', ADA)
    const phone = accounts.passkeys.add(newPasskey(ada, { label: 'Phone' }))

    expect(await server.getOwnPasskeys(ada)).toMatchObject([{ id: phone, label: 'Phone' }])
    expect(await actions.removePasskey({ passkeyId: phone })).toEqual({ ok: true })
    for (const task of answered.splice(0)) await task()

    expect(await server.getOwnPasskeys(ada)).toEqual([])
    expect(notes.sent.map(({ to }) => to)).toEqual([ADA.email])
    await actions.signOut()
  })
})

describe('adding a passkey', () => {
  it('asks for the options and adds the passkey through the adapter, mailing its note', async () => {
    const { sessions, useBrowser } = accounts
    const ada = await signInAs({ store: accounts, sessions, useBrowser }, 'first', ADA)
    const sentBefore = notes.sent.length
    expect(server.arePasskeysOn()).toBe(true)

    const started = await actions.getPasskeyOptions()
    if (!started.ok) throw new Error(`the options gave ${started.failure}`)
    const answer = ceremony.answerTo(started.options.challenge, TEST_RELYING_PARTY)
    expect(await actions.addPasskey({ answer, label: 'Laptop' })).toEqual({ ok: true })
    for (const task of answered.splice(0)) await task()

    expect(await server.getOwnPasskeys(ada)).toMatchObject([{ label: 'Laptop' }])
    expect(notes.sent.slice(sentBefore).map(({ to }) => to)).toEqual([ADA.email])
    await actions.signOut()
  })
})

describe('signing in with a passkey', () => {
  it('asks for the options and signs the passkey’s owner in through the adapter', async () => {
    await actions.signOut()
    const ada = accounts.idOf(ADA.email)
    const credentialId = newCredentialId()
    accounts.passkeys.add(newPasskey(ada, { credentialId }))
    const userHandle = await accounts.passkeys.userHandleFor(ada)

    const started = await actions.getPasskeyLoginOptions()
    if (!started.ok) throw new Error(`the options gave ${started.failure}`)
    const answer = ceremony.signInAnswer(started.options.challenge, TEST_RELYING_PARTY, {
      credentialId,
      userHandle,
      counter: 1,
    })
    expect(await actions.logInWithPasskey({ answer })).toEqual({ ok: true })

    expect(await server.getCurrentUser()).toMatchObject({ id: ada, email: ADA.email })
    await actions.signOut()
  })
})

describe('Google’s card', () => {
  it('reads and disconnects the signed-in account’s Google through the adapter, mailing its note', async () => {
    switchGoogleOn()
    const { sessions, useBrowser } = accounts
    const ada = await signInAs({ store: accounts, sessions, useBrowser }, 'first', ADA)
    await accounts.providerLinks.link(ada, GOOGLE, newGoogleSubject())
    const sentBefore = notes.sent.length
    expect(await server.getGoogleConnection(ada)).toBe('connected')

    expect(await actions.disconnectGoogle()).toEqual({ ok: true })
    for (const task of answered.splice(0)) await task()

    expect(await server.getGoogleConnection(ada)).toBe('available')
    expect(notes.sent.slice(sentBefore).map(({ to }) => to)).toEqual([ADA.email])
    await actions.signOut()
  })
})

describe('connecting Google', () => {
  it('opens the password step and connects Google through the adapter, mailing its note', async () => {
    switchGoogleOn()
    await actions.signOut()
    const ada = accounts.idOf(ADA.email)
    const sentBefore = notes.sent.length
    await accounts.pendingLinks.openForThisBrowser(googleAnswerFor(ADA.email), new Date())
    expect(await server.hasPendingGoogleLink()).toBe(true)

    expect(await actions.connectGoogle({ password: ADA.password })).toEqual({ ok: true })
    for (const task of answered.splice(0)) await task()

    expect(await server.hasPendingGoogleLink()).toBe(false)
    expect(await server.getCurrentUser()).toMatchObject({ id: ada })
    expect(await server.getGoogleConnection(ada)).toBe('connected')
    expect(notes.sent.slice(sentBefore).map(({ to }) => to)).toEqual([ADA.email])
    await actions.signOut()
  })

  it('reads the password step on the server’s own clock, anew for each request (#1904)', async () => {
    const now = new Date()
    vi.useFakeTimers({ now, toFake: ['Date'] })
    try {
      await accounts.pendingLinks.openForThisBrowser(googleAnswerFor(ADA.email), now)
      expect(await server.hasPendingGoogleLink()).toBe(true)

      // A time read once, when the server loaded, would still read the step as open
      vi.setSystemTime(now.getTime() + PENDING_LINK_TTL_MS + 60_000)
      expect(await server.hasPendingGoogleLink()).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })
})
