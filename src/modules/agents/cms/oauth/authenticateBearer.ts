import type { MCPAccessSettings, MCPPluginConfig } from '@payloadcms/plugin-mcp'
import { type Payload, type PayloadRequest, UnauthorizedError } from 'payload'

import type { User } from '@/payload-types'
import { ACCOUNTS_COLLECTION, type ItemId } from '@/platform/lib'

import type { Scope } from '../../domain/scopes'
import type { AccessTokenFlowsFor } from '../flows'
import { accessFromOptions } from '../pluginAccess'

/**
 * Accounts' read of the stored account an agent's credential acts as, or null once it is gone, is no
 * longer an agent's or can't be read (#1928). `payload.config.ts` hands it in, because one area may
 * not import another.
 */
export type FindAgentUser = (payload: Payload, id: ItemId) => Promise<User | null>

/**
 * Settings for a request that carries one of our access tokens (#1501), or Unauthorized. The core
 * decides (`checkAccessToken`); this turns its yes into what the MCP plugin serves: the stored user
 * collection access applies to, and everything the options offer, which the scopes then narrow.
 * Every refusal is the same 401, so nothing says which check failed.
 */
export async function authenticateOAuth(
  { accessFor, findAgentUser }: { accessFor: AccessTokenFlowsFor; findAgentUser: FindAgentUser },
  req: PayloadRequest,
  token: string,
  resource: string,
  options: MCPPluginConfig,
): Promise<{ settings: MCPAccessSettings; scopes: Scope[] }> {
  const answer = await accessFor(req).checkAccessToken(token, resource)
  if (!answer.ok) throw new UnauthorizedError()
  const user = await findAgentUser(req.payload, answer.agentId)
  if (!user) throw new UnauthorizedError()
  return {
    settings: {
      // Rate limits count per client, as they count per key
      id: `oauth-client-${answer.clientRecord}`,
      user: { ...user, collection: ACCOUNTS_COLLECTION, _strategy: 'mcp-oauth' },
      ...accessFromOptions(options),
    } as MCPAccessSettings,
    scopes: answer.scopes,
  }
}
