import 'server-only'

import { randomUUID } from 'node:crypto'

import OAuth2Server from '@node-oauth/oauth2-server'
import type {
  AuthorizationCode,
  AuthorizationCodeModel,
  Client,
  RefreshToken,
  RefreshTokenModel,
  Token,
} from '@node-oauth/oauth2-server'

import type { ItemId } from '@/platform/lib'

import { clientIsOn } from '../../domain/oauth/client'
import { OAUTH_GRANTS, OAUTH_LIFETIMES } from '../../domain/oauth/constants'
import { redirectUriMatches } from '../../domain/oauth/redirectUri'
import { generateToken } from '../../domain/oauth/secrets'
import { checkToken } from '../../domain/oauth/tokens'
import type { Credential, Grantee } from '../../domain/oauth/types'
import type { CredentialStore, OAuthStores } from '../../domain/ports'
import { recordAllows } from '../../domain/scopes'

/** The answer when the approval these tokens would come from was ended by a replay */
const ended = () => new OAuth2Server.InvalidGrantError('Invalid grant: the grant has ended')

export type OAuthModel = AuthorizationCodeModel & RefreshTokenModel
/** A stored credential handed to the library and handed back to us, with the stored one it came from */
type WithRow<T> = T & { credentialId: ItemId }

/**
 * Spends a code or a refresh token, once. Losing means another request spent it a moment ago: a
 * replay, so the family ends.
 */
async function spendOrEndFamily(
  credentials: CredentialStore,
  credential: WithRow<{ user: object }>,
  at: Date,
): Promise<boolean> {
  const won = await credentials.spend(credential.credentialId, at)
  if (!won) await credentials.endFamily((credential.user as Grantee).family ?? '', at)
  return won
}

/** The library's `Client` for a registered client: public, so no secret, with the grants we offer */
const libraryClient = (id: string): Client => ({ id, grants: [...OAUTH_GRANTS] })

/** What every credential of one approval holds: the client, the account, the audience, the scope */
const issuedTo = (who: Grantee, client: Client, family: string, scope: string[] | undefined) => ({
  family,
  clientId: client.credentialClientId as ItemId,
  agentId: who.agentId,
  consentedBy: who.consentedBy,
  resource: who.resource,
  scope: scope ?? [],
})

/** The stored form of what the approval gave a credential, as the library's `user` hands it back */
const grantee = (c: Credential): Grantee => ({
  agentId: c.agentId,
  consentedBy: c.consentedBy,
  resource: c.resource,
  family: c.family,
})

/**
 * What `@node-oauth/oauth2-server` asks of storage, answered from the sign-in's stores (#1501,
 * #1924), reached only through their ports. The library decides the protocol (PKCE, expiry,
 * redirect and client checks, error codes); this decides what is remembered, and enforces the
 * three rules the library leaves to its model: a credential is spent atomically, a spent one used
 * again ends its family, and a token's audience and client must still be valid.
 *
 * The library's "user" is a `Grantee`: the agent account the tool acts as, the admin who approved,
 * the audience, and the family. Credentials are generated here so each carries its kind's prefix.
 * `now` is the clock, read at each step as the old code read it.
 */
export function createOAuthModel(
  { clients, credentials, accounts }: OAuthStores,
  expectedResource: string,
  now: () => Date,
): OAuthModel {
  /** The credential if it may be used now; a replay ends its whole family. */
  const usable = async (
    secret: string,
    kind: 'code' | 'refresh',
  ): Promise<Credential | null> => {
    const found = await credentials.findBySecret(secret)
    if (!found || found.kind !== kind) return null
    const denial = checkToken(found, { kind, resource: expectedResource, now: now() })
    if (denial === 'used') await credentials.endFamily(found.family, now())
    if (denial) return null
    if (await credentials.isFamilyEnded(found.family)) return null
    return (await accounts.isAgent(found.agentId)) ? found : null
  }

  const clientOf = (c: Credential): Client => libraryClient(c.client.clientId)

  /** A stored credential as the library hands it back, with the stored one it came from */
  const storedBy = (found: Credential) => ({
    scope: found.scope,
    client: clientOf(found),
    user: grantee(found),
    credentialId: found.id,
  })

  return {
    async getClient(clientId) {
      const client = await clients.findClient(clientId)
      if (!clientIsOn(client, now())) return false
      return {
        ...libraryClient(client.clientId),
        redirectUris: client.redirectUris,
        credentialClientId: client.id,
        agentId: client.agentId,
        scopes: client.scopes,
      }
    },

    async validateRedirectUri(redirectUri, client) {
      return redirectUriMatches(client.redirectUris as string[], redirectUri)
    },

    // A client is never given more than its record allows, whatever it asks for
    async validateScope(_user, client, scope) {
      const wanted = scope ?? []
      return recordAllows(wanted, client.scopes as string[]) ? wanted : false
    },

    generateAuthorizationCode: async () => generateToken('code'),
    generateAccessToken: async () => generateToken('access'),
    generateRefreshToken: async () => generateToken('refresh'),

    async saveAuthorizationCode(code, client, user) {
      const who = user as Grantee
      await credentials.save({
        ...issuedTo(who, client, randomUUID(), code.scope),
        kind: 'code',
        secret: code.authorizationCode,
        expiresAt: code.expiresAt,
        redirectUri: code.redirectUri,
        codeChallenge: code.codeChallenge,
      })
      return { ...code, client, user } as AuthorizationCode
    },

    async getAuthorizationCode(secret) {
      const found = await usable(secret, 'code')
      if (!found) return false
      return {
        ...storedBy(found),
        authorizationCode: secret,
        expiresAt: found.expiresAt,
        redirectUri: found.redirectUri ?? '',
        codeChallenge: found.codeChallenge ?? undefined,
        codeChallengeMethod: 'S256',
      } as WithRow<AuthorizationCode>
    },

    async revokeAuthorizationCode(code) {
      return spendOrEndFamily(credentials, code as WithRow<AuthorizationCode>, now())
    },

    async saveToken(token, client, user) {
      const who = user as Grantee
      const family = who.family ?? randomUUID()
      const base = issuedTo(who, client, family, token.scope)
      // A family that has ended takes no new row, and one that ends while these are saved loses
      // them: ending a family is one step (`endFamily`), so either it ran first and the second
      // look finds it, or it ran later and covered these rows. The tool gets no tokens.
      if (await credentials.isFamilyEnded(family)) throw ended()
      await credentials.save({
        ...base,
        kind: 'access',
        secret: token.accessToken,
        expiresAt:
          token.accessTokenExpiresAt ??
          new Date(now().getTime() + OAUTH_LIFETIMES.accessSeconds * 1000),
      })
      if (token.refreshToken && token.refreshTokenExpiresAt) {
        await credentials.save({
          ...base,
          kind: 'refresh',
          secret: token.refreshToken,
          expiresAt: token.refreshTokenExpiresAt,
        })
      }
      if (await credentials.isFamilyEnded(family)) {
        await credentials.endFamily(family, now())
        throw ended()
      }
      const saved: Token = {
        accessToken: token.accessToken,
        accessTokenExpiresAt: token.accessTokenExpiresAt,
        refreshToken: token.refreshToken,
        refreshTokenExpiresAt: token.refreshTokenExpiresAt,
        scope: token.scope,
        client,
        user: { ...who, family },
      }
      return saved
    },

    async getRefreshToken(secret) {
      const found = await usable(secret, 'refresh')
      if (!found) return false
      return {
        ...storedBy(found),
        refreshToken: secret,
        refreshTokenExpiresAt: found.expiresAt,
      } as WithRow<RefreshToken>
    },

    async revokeToken(token) {
      return spendOrEndFamily(credentials, token as WithRow<RefreshToken>, now())
    },

    // Our own check authenticates MCP requests (cms/oauth/authenticateBearer.ts)
    async getAccessToken() {
      return false
    },
  }
}
