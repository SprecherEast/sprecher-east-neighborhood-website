import type { Client } from '@libsql/client'
import type { Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { getServerSideURL } from '@/platform/lib/getURL'
import {
  bootPayload,
  createAccount,
  testPassword,
  type Account,
} from '@/platform/payload/testing/inMemoryPayload'

import {
  approvalFor,
  BROWSER,
  clientFor,
  pkcePair,
  pressed,
  REDIRECT,
  requestFor,
} from '../testing/connection'

/**
 * The token address on Payload with Accounts' own reader (#1929), which only the app shell hands
 * to the sign-in: each exchange asks again whether the account is still an agent's. How the route
 * reads its form: `route.test.ts`. What else the exchange refuses is tested in the agents module.
 */

const request = vi.hoisted(() => ({ headers: new Headers() }))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ headers: async () => request.headers }))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`)
  },
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
}))

let payload: Payload
let admin: Account
let agent: Account
let clientId: string
const { verifier, challenge } = pkcePair()

beforeAll(async () => {
  ;({ payload } = await bootPayload())
  admin = await createAccount(payload, 'admin', 'ana')
  agent = await createAccount(payload, 'agent', 'scout')
  const client = await payload.create({
    collection: 'oauth-clients',
    data: clientFor(agent.id),
    user: admin,
    overrideAccess: false,
  })
  clientId = client.clientId ?? ''
  const { token } = await payload.login({
    collection: 'users',
    data: { email: admin.email, password: testPassword(admin.name ?? '') },
  })
  request.headers = new Headers({ ...BROWSER.fromThisSite, cookie: `payload-token=${token}` })
}, 60_000)

/** Presses Allow on the approval page as the signed-in admin */
const allow = async () => {
  const { decideConnectionForm } = await import('@/modules/agents/actions')
  return decideConnectionForm(
    await approvalFor(admin.id, requestFor(clientId, challenge)),
    null,
    pressed('approve'),
  )
}

describe('the token address, for the account a token acts as', () => {
  /** The route's answer to a form, as the AI tool's server posts it */
  const post = async (form: Record<string, string>) => {
    const { POST } = await import('./route')
    const answer = await POST(
      new Request(`${getServerSideURL()}/oauth/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: clientId, ...form }).toString(),
      }),
    )
    return { status: answer.status, body: (await answer.json()) as Record<string, string> }
  }

  /** Allows the connection and trades its code: the refresh token */
  const connect = async () => {
    const sent = await allow().catch((error: Error) => error.message)
    const code = new URL(String(sent).replace('NEXT_REDIRECT ', '')).searchParams.get('code')
    const { status, body } = await post({
      grant_type: 'authorization_code',
      code: code ?? '',
      code_verifier: verifier,
      redirect_uri: REDIRECT,
    })
    expect(status).toBe(200)
    return body.refresh_token ?? ''
  }
  const refresh = (token: string) => post({ grant_type: 'refresh_token', refresh_token: token })
  const REFUSED = {
    status: 400,
    body: { error: 'invalid_grant', error_description: 'The grant is not valid.' },
  }

  it('refuses a refresh token once the account is no longer an agent', async () => {
    const token = await connect()
    const setRole = (role: Account['role']) =>
      payload.db.updateOne({ collection: 'users', id: agent.id, data: { role } })
    await setRole('guest')
    try {
      expect(await refresh(token)).toEqual(REFUSED)
    } finally {
      await setRole('agent')
    }
    expect((await refresh(token)).status).toBe(200)
  })

  // Last: it takes the agent account away
  it('refuses a refresh token whose account is gone', async () => {
    const token = await connect()
    // The database refuses to delete an account its tokens still name, so its foreign keys are off
    // for this one delete: the token then names an account that is gone, and the check refuses it
    const { client } = payload.db as unknown as { client: Client }
    await client.execute('PRAGMA foreign_keys = OFF')
    try {
      await client.execute({ sql: 'DELETE FROM users WHERE id = ?', args: [agent.id] })
    } finally {
      await client.execute('PRAGMA foreign_keys = ON')
    }
    expect(await refresh(token)).toEqual(REFUSED)
  })
})
