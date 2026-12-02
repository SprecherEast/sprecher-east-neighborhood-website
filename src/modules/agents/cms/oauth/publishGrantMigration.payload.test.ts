import type { Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import {
  grantPublishToClaude,
  revokePublishFromClaude,
} from '@/migrations/20261202_075615_publish_on_request'
import type { Account } from '@/platform/payload/testing/inMemoryPayload'
import { createMcpKey, mcpClient } from '@/platform/payload/testing/mcpRequest'

import { OAUTH_CLIENTS } from '../../domain/oauth/constants'
import { bootOAuth, registerClient, signIn } from '../../testing/oauthFlow'

/**
 * The one-time grant in the publish-on-request migration (#1659): the Claude client and the
 * tokens it already holds get the `publish` scope, so the connection is offered `publishItem`
 * with no new sign-in. Another client, a switched-off one and every API key are left as they were.
 * Applying it twice changes nothing more; rolling it back takes the scope away again.
 */

const KEY = 'scout-key-for-the-grant-test-0123456789'
let payload: Payload
let admin: Account
let agent: Account
let claudeId: string
let accessToken: string
let otherId: string
let offId: string
type Db = Parameters<typeof grantPublishToClaude>[0]
let db: Db
let mcp: ReturnType<typeof mcpClient>

const scopesOf = async (clientId: string) => {
  const { docs } = await payload.find({
    collection: OAUTH_CLIENTS,
    where: { clientId: { equals: clientId } },
    overrideAccess: true,
    depth: 0,
  })
  return docs[0]?.scopes ?? []
}

beforeAll(async () => {
  const booted = await bootOAuth()
  payload = booted.payload
  admin = booted.admin
  agent = booted.agent
  claudeId = booted.clientId
  mcp = mcpClient(payload.config)
  // Signed in before the grant, as the live connection was: read and suggest only
  accessToken = (await signIn(payload, admin, claudeId, 'read suggest')).body.access_token
  otherId = await registerClient(payload, admin, agent, {
    name: 'Other tool',
    redirectUris: ['https://tool.example.com/callback'],
  })
  offId = await registerClient(payload, admin, agent, { name: 'Claude (old)', enabled: false })
  await createMcpKey(payload, admin, agent.id, KEY)
  db = payload.db.drizzle as unknown as Db
}, 60_000)

describe('the publish grant', () => {
  it('gives the live Claude connection publishItem with no new sign-in', async () => {
    expect((await mcp.tools(accessToken)).tools).not.toContain('publishItem')
    await grantPublishToClaude(db)
    expect(await scopesOf(claudeId)).toEqual(['read', 'suggest', 'publish'])
    expect((await mcp.tools(accessToken)).tools).toContain('publishItem')
  })

  it('leaves another client, a switched-off client and API keys as they were', async () => {
    expect(await scopesOf(otherId)).toEqual(['read', 'suggest'])
    expect(await scopesOf(offId)).toEqual(['read', 'suggest'])
    expect((await mcp.tools(KEY)).tools).not.toContain('publishItem')
  })

  it('changes nothing more when applied again', async () => {
    await grantPublishToClaude(db)
    expect(await scopesOf(claudeId)).toEqual(['read', 'suggest', 'publish'])
    const { docs } = await payload.find({
      collection: 'oauth-tokens',
      overrideAccess: true,
      depth: 0,
      limit: 10,
    })
    for (const token of docs) {
      expect(
        String(token.scope)
          .split(' ')
          .filter((s) => s === 'publish'),
      ).toHaveLength(1)
    }
  })

  it('takes the scope back when rolled back', async () => {
    await revokePublishFromClaude(db)
    expect(await scopesOf(claudeId)).toEqual(['read', 'suggest'])
    expect((await mcp.tools(accessToken)).tools).not.toContain('publishItem')
  })
})
