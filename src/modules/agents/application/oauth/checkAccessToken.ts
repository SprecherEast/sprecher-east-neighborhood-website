import { checkToken } from '../../domain/oauth/tokens'
import type { AccessTokenAnswer, AgentAccounts, CredentialStore } from '../../domain/ports'
import { effectiveScopes } from '../../domain/scopes'

/** What the check reads: the token by its secret, whether its family ended, and its account. */
export type AccessTokenStores = {
  credentials: Pick<CredentialStore, 'findBySecret' | 'isFamilyEnded'>
  accounts: Pick<AgentAccounts, 'isAgent'>
}

const REFUSED: AccessTokenAnswer = { ok: false }

/**
 * Whether an access token may be used now (#1501, #1936): the lock on every MCP call, so everything
 * is read again on each one and nothing is remembered. The token must be one we issued, an access
 * token, live, unrevoked, for exactly the MCP address `resource` (the audience), and its client
 * still on, unexpired and acting as the same agent account; nothing of its family may have been
 * revoked, since a token saved while the family was ending carries no mark of its own; and its
 * account must still be an agent's. The scopes are what the token was given that the client's record
 * still allows, so narrowing a client applies at once. Every refusal is the same, with no reason. A
 * read that fails throws, which lets nobody in either.
 */
export async function checkAccessToken(
  { credentials, accounts }: AccessTokenStores,
  token: string,
  resource: string,
  now: Date,
): Promise<AccessTokenAnswer> {
  const credential = await credentials.findBySecret(token)
  if (!credential || checkToken(credential, { kind: 'access', resource, now })) return REFUSED
  if (await credentials.isFamilyEnded(credential.family)) return REFUSED
  if (!(await accounts.isAgent(credential.agentId))) return REFUSED
  return {
    ok: true,
    clientRecord: credential.client.id,
    agentId: credential.agentId,
    scopes: effectiveScopes(credential.client.scopes, credential.scope),
  }
}
