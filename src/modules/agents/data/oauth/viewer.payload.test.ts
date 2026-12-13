import type { Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { may } from '@/platform/lib'

import {
  createAccount,
  testPassword,
  type Account,
} from '@/platform/payload/testing/inMemoryPayload'
import { createMcpKey } from '@/platform/payload/testing/mcpRequest'

import { signConsent, verifyConsent } from '../../domain/oauth/consent'
import { describeConsentTicketsContract } from '../../testing/consentTicketsContract'
import { bootOAuth, signIn } from '../../testing/oauthFlow'

/**
 * Who the `Viewers` port on Payload says is signed in (#1501, #1925): the guard that decides who is
 * shown the approval. It reads a real session the way a browser request carries one, a cookie
 * with the fetch-metadata headers, so each case below is an account and a request, not a hand-made
 * viewer. Then the approval page's other two reads on Payload: the consent tickets, signed with the
 * site's secret, and an agent account's display name.
 */

vi.mock('server-only', () => ({}))

let payload: Payload
let admin: Account
let agent: Account
const cookies: Record<string, string> = {}
const KEY = 'viewer-suite-key-0123456789abcdef'

const SAME_ORIGIN = {
  'sec-fetch-site': 'same-origin',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-dest': 'document',
}
/** A browser opening the page from a link on another site, as every browser sends it */
const FROM_ANOTHER_SITE = { ...SAME_ORIGIN, 'sec-fetch-site': 'cross-site' }

const cookieFor = async (account: Account) => {
  const { token } = await payload.login({
    collection: 'users',
    data: { email: account.email, password: testPassword(account.name ?? '') },
  })
  return `payload-token=${token}`
}
const adapter = async () => (await import('../adapter')).agentsAdapter
const viewer = async (headers: Record<string, string>) =>
  (await adapter()).viewers(payload).viewerOf(new Headers(headers))

beforeAll(async () => {
  ;({ payload, admin, agent } = await bootOAuth())
  cookies.admin = await cookieFor(admin)
  cookies.editor = await cookieFor(await createAccount(payload, 'editor', 'ed'))
  cookies.guest = await cookieFor(await createAccount(payload, 'guest', 'gus'))
  await createMcpKey(payload, admin, agent.id, KEY)
}, 60_000)
describe('the viewers on Payload', () => {
  it('says an admin is an admin, with their account id', async () => {
    expect(await viewer({ ...SAME_ORIGIN, cookie: cookies.admin ?? '' })).toEqual({
      id: String(admin.id),
      role: 'admin',
    })
  })

  it.each(['editor', 'guest'])('says a signed-in %s is not an admin', async (role) => {
    const found = await viewer({ ...SAME_ORIGIN, cookie: cookies[role] ?? '' })
    expect(found).not.toBeNull()
    expect(may(found, 'administer')).toBe(false)
    expect(found?.role).toBe(role)
  })

  it('says nobody is signed in with no cookie', async () => {
    expect(await viewer(SAME_ORIGIN)).toBeNull()
  })

  it.each(['same-site', 'none'])(
    'signs an admin in on a `%s` visit (a sibling subdomain, a typed address)',
    async (site) => {
      const visit = { ...SAME_ORIGIN, 'sec-fetch-site': site }
      expect(await viewer({ ...visit, cookie: cookies.admin ?? '' })).toEqual({
        id: String(admin.id),
        role: 'admin',
      })
    },
  )

  it('ignores the cookie on a top-level visit from another site', async () => {
    expect(await viewer({ ...FROM_ANOTHER_SITE, cookie: cookies.admin ?? '' })).toBeNull()
  })

  it('ignores a visit from another site even where Payload would sign the cookie in', async () => {
    // Our own check, not Payload's: its rule for cross-site visits changes between versions
    vi.spyOn(payload, 'auth').mockResolvedValue({
      user: { id: admin.id, role: 'admin', collection: 'users' },
      permissions: {},
      responseHeaders: new Headers(),
    } as never)
    expect(await viewer({ ...FROM_ANOTHER_SITE, cookie: cookies.admin ?? '' })).toBeNull()
  })

  it('is no one for a credential that is no account, even one Payload says is an admin', async () => {
    // Payload's own check does not sign an MCP API key in as anyone today; this is the guard for
    // a strategy that ever gave a non-account user a role
    vi.spyOn(payload, 'auth').mockResolvedValue({
      user: { id: 5, role: 'admin', collection: 'payload-mcp-api-keys' },
      permissions: {},
      responseHeaders: new Headers(),
    } as never)
    expect(await viewer({ ...SAME_ORIGIN, authorization: 'Bearer anything' })).toBeNull()
  })

  it('is no one for an API key sent as a header', async () => {
    expect(
      await viewer({ ...SAME_ORIGIN, authorization: `payload-mcp-api-keys API-Key ${KEY}` }),
    ).toBeNull()
  })

  it('is no one for an OAuth access token, which signs in to nothing but the AI agent address', async () => {
    const { body } = await signIn(payload, admin, (await clientId()) ?? '')
    expect(await viewer({ ...SAME_ORIGIN, authorization: `Bearer ${body.access_token}` })).toBeNull()
  })
})

const clientId = async () => {
  const { docs } = await payload.find({ collection: 'oauth-clients', overrideAccess: true })
  return docs[0]?.clientId
}

describe('getOAuthContext', () => {
  it('names this site without trailing slashes, the same way in the issuer and in every `iss`', async () => {
    const { getOAuthContext } = await import('./context')
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.test//')
    try {
      const { origin, resource } = await getOAuthContext()
      expect(origin).toBe('https://sprechereast.test')
      expect(resource).toBe('https://sprechereast.test/api/mcp')
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

describe("an agent account's display name on Payload", () => {
  const accounts = async () => (await adapter()).oauthStores(payload).accounts

  it('gives the display name of an account, and only that', async () => {
    expect(await (await accounts()).displayName(String(agent.id))).toBe(agent.name)
  })

  it('gives null for an account that does not exist, or an id no account could have', async () => {
    expect(await (await accounts()).displayName('999999')).toBeNull()
    expect(await (await accounts()).displayName('abc')).toBeNull()
  })

  it('asks for the name alone, never the whole account', async () => {
    const find = vi.spyOn(payload, 'findByID')
    await (await accounts()).displayName(String(agent.id))
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ select: { name: true } }))
    find.mockRestore()
  })
})

// Runs after the file's own `beforeAll` has booted Payload
describeConsentTicketsContract('signed on Payload', async () =>
  (await adapter()).consentTickets(payload),
)

describe('the consent tickets on Payload', () => {
  const request = {
    clientId: 'mcp_a',
    redirectUri: 'https://claude.ai/cb',
    state: 's',
    codeChallenge: 'c'.repeat(43),
    resource: 'https://sprechereast.test/api/mcp',
    scope: 'read',
  }
  const now = new Date('2026-12-13T12:00:00.000Z')
  const tickets = async () => (await adapter()).consentTickets(payload)

  it('signs the stored id with the site secret, so a ticket is the same as before ids became text', async () => {
    const ticket = (await tickets()).issue(request, String(admin.id), now)
    expect(ticket).toBe(signConsent(request, { adminId: admin.id, now, secret: payload.secret }))
    expect(verifyConsent(ticket, request, { adminId: admin.id, now, secret: payload.secret })).toBe(
      true,
    )
  })

  it('issues no ticket for an id no account could have, and accepts none for it', async () => {
    const signed = await tickets()
    const ticket = signed.issue(request, String(admin.id), now)
    for (const id of ['abc', '0', '', '007']) {
      expect(() => signed.issue(request, id, now)).toThrow()
      expect(signed.accepts(ticket, request, id, now)).toBe(false)
    }
  })
})
