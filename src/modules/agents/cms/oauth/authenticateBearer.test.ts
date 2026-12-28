import type { MCPPluginConfig } from '@payloadcms/plugin-mcp'
import { type PayloadRequest, UnauthorizedError } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { AccessTokenAnswer } from '../../domain/ports'
import { authenticateOAuth } from './authenticateBearer'

/**
 * The edge of the access token check (#1936): the core's answer turned into the plugin's settings,
 * and every no, the core's or Accounts', into the same 401.
 */

const RESOURCE = 'https://sprechereast.com/api/mcp'
const YES: AccessTokenAnswer = { ok: true, clientRecord: '3', agentId: '9', scopes: ['read'] }
const USER = { id: 9, name: 'scout', role: 'agent' }
const OPTIONS = {
  collections: { events: { enabled: { find: true } } },
} as unknown as MCPPluginConfig

const ask = (answer: AccessTokenAnswer, user: typeof USER | null = USER) => {
  const req = { payload: {} } as PayloadRequest
  const checkAccessToken = vi.fn(async () => answer)
  const accessFor = vi.fn(() => ({ checkAccessToken }))
  const findAgentUser = vi.fn(async () => user as never)
  const asked = authenticateOAuth({ accessFor, findAgentUser }, req, 'sea_x', RESOURCE, OPTIONS)
  return { req, checkAccessToken, accessFor, findAgentUser, asked }
}

describe('authenticateOAuth', () => {
  it('serves the account the core named, under its client’s own id for the rate limit', async () => {
    const { req, checkAccessToken, accessFor, findAgentUser, asked } = ask(YES)
    expect(await asked).toEqual({
      settings: {
        id: 'oauth-client-3',
        user: { ...USER, collection: 'users', _strategy: 'mcp-oauth' },
        events: { find: true },
        'payload-mcp-tool': {},
      },
      scopes: ['read'],
    })
    expect(accessFor).toHaveBeenCalledWith(req)
    expect(checkAccessToken).toHaveBeenCalledWith('sea_x', RESOURCE)
    expect(findAgentUser.mock.calls).toEqual([[req.payload, '9']])
  })

  it('refuses what the core refuses, and reads no account for it', async () => {
    const { findAgentUser, asked } = ask({ ok: false })
    await expect(asked).rejects.toThrow(UnauthorizedError)
    expect(findAgentUser).not.toHaveBeenCalled()
  })

  it('refuses the same way an account that stopped being an agent’s since the check', async () => {
    const refused = await ask({ ok: false }).asked.catch((error: unknown) => error)
    const gone = await ask(YES, null).asked.catch((error: unknown) => error)
    expect(gone).toBeInstanceOf(UnauthorizedError)
    expect(gone).toEqual(refused)
  })
})
