// First: it gives Next's request scope a real AsyncLocalStorage before `next/headers` loads
import { inNextRequest } from '@/platform/service/next/testing/nextRequestScope'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  bootPayload,
  createAccount,
  testPassword,
  type Account,
} from '@/platform/payload/testing/inMemoryPayload'
import { nextWebRequest } from '@/platform/service/next'

import type * as ChallengeCookie from './passkeyChallengeCookie'
import type * as Session from './session'
import type * as SocialAccounts from './socialAccounts'
import type * as SocialLinkRequests from './socialLinkRequests'
import { testAccountId } from '../testing/ids'

/**
 * Every `Set-Cookie` header the accounts module sends, through the Web request port and its
 * Next.js adapter (#1899), exactly as `main` sent it before the port: name, value, every flag and
 * lifetime, read from a real Next.js request scope with the production setting (Secure,
 * `__Host-`). The password sign-in is compared live with Payload's own Next.js helper, which
 * `main` called; the rest with the headers `main`'s code sent for the same calls at the same
 * moment, recorded once from `main` (e3746c3f, 2026-12-19). A sign-in token is a new JWT each
 * time, so it is checked for its shape and claims and written `<jwt>`; every other value is exact.
 */

vi.mock('server-only', () => ({}))

const NOW = new Date('2026-12-19T10:00:00.000Z')
const SECURE = 'Secure; HttpOnly'
const TWO_HOURS = `Expires=Sat, 19 Dec 2026 12:00:00 GMT; ${SECURE}; SameSite=lax`
const A_WEEK = `Expires=Sat, 26 Dec 2026 10:00:00 GMT; ${SECURE}; SameSite=lax`
const CHALLENGE = '__Host-sprecher-east-passkey-challenge'
const FLOW = '__Host-sprecher-east-social-flow'

/** What `main` sent, recorded from its code (see above). */
const MAIN = {
  signIn: `payload-token=<jwt>; Path=/; ${TWO_HOURS}`,
  keepSignedIn: `payload-token=<jwt>; Path=/; ${A_WEEK}`,
  signOut: 'payload-token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure',
  challenge:
    `${CHALLENGE}=eyJjaWQiOjcsImV4cCI6MTc5NzY3NDcwMDAwMH0.kgs2qzRr0NCUOgSHKQCVYyVmaN-_h3mwyWRGvKo5jfE` +
    `; Path=/; Expires=Sat, 19 Dec 2026 10:05:00 GMT; Max-Age=300; ${SECURE}; SameSite=strict`,
  challengeTaken: `${CHALLENGE}=; Path=/; Max-Age=0; ${SECURE}; SameSite=strict`,
  flow:
    `${FLOW}=eyJwcm92aWRlciI6Imdvb2dsZSIsInN0YXRlIjoicyIsImNvZGVWZXJpZmllciI6InYiLCJub25jZSI6Im4iLC` +
    'JsaW5rQWNjb3VudElkIjpudWxsLCJleHAiOjE3OTc2NzUwMDAwMDB9.sWidC5zvvEewhHHD6gM5-VcMBCseNQ-UNZwAvhDY3xY' +
    `; Path=/; Expires=Sat, 19 Dec 2026 10:10:00 GMT; Max-Age=600; ${SECURE}; SameSite=lax`,
  pendingLink:
    `${FLOW}=eyJwaWQiOjMxLCJleHAiOjE3OTc2NzUwMDAwMDB9.RsV7tgZOsbrAe0MtdDkjfI3YQXvtRcgDyPIyEamQhQ4` +
    `; Path=/; Expires=Sat, 19 Dec 2026 10:10:00 GMT; Max-Age=600; ${SECURE}; SameSite=lax`,
  flowTaken: `${FLOW}=; Path=/; Max-Age=0; ${SECURE}; SameSite=lax`,
}

const JWT = /^payload-token=([\w-]+\.([\w-]+)\.[\w-]+);/

/** The one `Set-Cookie` header the call sent, its sign-in token checked and written `<jwt>`. */
async function sentBy(call: () => Promise<unknown>, headers: Record<string, string> = {}) {
  const { setCookie } = await inNextRequest({ headers }, call)
  expect(setCookie).toHaveLength(1)
  const [line = ''] = setCookie
  const token = JWT.exec(line)
  if (!token) return { line, claims: null }
  const claims = JSON.parse(Buffer.from(token[2] ?? '', 'base64url').toString('utf8'))
  return { line: line.replace(token[1] ?? '', '<jwt>'), claims }
}

let config: Awaited<ReturnType<typeof bootPayload>>['config']
let payload: Awaited<ReturnType<typeof bootPayload>>['payload']
let session: typeof Session
let ada: Account
let cy: { email: string; password: string; id: number }

beforeAll(async () => {
  // The users collection reads Secure from NODE_ENV when the config loads; the in-memory
  // database is made only outside production, so the setting goes back before Payload boots
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('DATABASE_URI', 'file::memory:')
  vi.stubEnv('PAYLOAD_SECRET', 'in-memory-test-secret-0123456789abcdef')
  vi.stubEnv('SMTP_HOST', '')
  await (await import('@payload-config')).default
  vi.stubEnv('NODE_ENV', 'test')
  ;({ payload, config } = await bootPayload())
  ada = await createAccount(payload, 'guest', 'ada')
  const account = await createAccount(payload, 'guest', 'cy')
  cy = { email: account.email, password: testPassword('cy'), id: account.id }
  session = await import('./session')
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
}, 60_000)

afterAll(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('the auth cookie', () => {
  const exp = (hours: number) => NOW.getTime() / 1000 + hours * 3600

  it('a password sign-in sends what Payload’s own Next.js helper sends', async () => {
    const { login } = await import('@payloadcms/next/auth')
    const { email, password } = cy
    const helper = await sentBy(() => login({ config, collection: 'users', email, password }))
    const ours = await sentBy(() => session.startSession(nextWebRequest, { email, password, rememberMe: false }))

    expect(payload.collections.users.config.auth.cookies.secure).toBe(true)
    expect(ours.line).toBe(helper.line)
    expect(ours.line).toBe(MAIN.signIn)
    expect(ours.claims).toMatchObject({ id: cy.id, collection: 'users', exp: exp(2) })
  })

  it('"Keep me signed in" sends the week-long cookie main sent', async () => {
    const values = { email: cy.email, password: cy.password, rememberMe: true }
    const sent = await sentBy(() => session.startSession(nextWebRequest, values))
    expect(sent.line).toBe(MAIN.keepSignedIn)
    expect(sent.claims).toMatchObject({ id: cy.id, exp: exp(7 * 24) })
  })

  it('a passkey or Google sign-in sends the same cookie, short and long', async () => {
    const short = await sentBy(() => session.startSessionFor(nextWebRequest, testAccountId(ada.id)))
    expect(short.line).toBe(MAIN.signIn)
    expect(short.claims).toMatchObject({ id: ada.id, exp: exp(2) })
    const options = { rememberMe: true }
    const long = await sentBy(() => session.startSessionFor(nextWebRequest, testAccountId(ada.id), options))
    expect(long.line).toBe(MAIN.keepSignedIn)
  })

  it('signing out clears it as main did', async () => {
    const { token } = await payload.login({ collection: 'users', data: cy })
    const sent = await sentBy(() => session.endSession(nextWebRequest), {
      authorization: `JWT ${token}`,
    })
    expect(sent.line).toBe(MAIN.signOut)
  })
})

describe('the flow cookies', () => {
  let challenge: typeof ChallengeCookie
  let social: typeof SocialAccounts
  let links: typeof SocialLinkRequests

  beforeAll(async () => {
    challenge = await import('./passkeyChallengeCookie')
    social = await import('./socialAccounts')
    links = await import('./socialLinkRequests')
  })

  it('a passkey’s challenge is set and taken as main did', async () => {
    const saved = await sentBy(() => challenge.saveChallengeCookie(nextWebRequest, 7, NOW))
    expect(saved.line).toBe(MAIN.challenge)
    const taken = await sentBy(() => challenge.takeChallengeCookie(nextWebRequest, NOW))
    expect(taken.line).toBe(MAIN.challengeTaken)
  })

  it('a Google sign-in and a pending link share one cookie, flags and lifetime, as on main', async () => {
    const flow = { provider: 'google' as const, state: 's', codeVerifier: 'v', nonce: 'n' }
    const started = { ...flow, linkAccountId: null }
    expect((await sentBy(() => social.saveSocialFlow(nextWebRequest, started, NOW))).line).toBe(
      MAIN.flow,
    )
    expect((await sentBy(() => social.takeSocialFlow(nextWebRequest, NOW))).line).toBe(
      MAIN.flowTaken,
    )
    expect((await sentBy(() => links.savePendingLinkCookie(nextWebRequest, 31, NOW))).line).toBe(
      MAIN.pendingLink,
    )
    expect((await sentBy(() => links.takePendingLinkCookie(nextWebRequest, NOW))).line).toBe(
      MAIN.flowTaken,
    )
  })
})
