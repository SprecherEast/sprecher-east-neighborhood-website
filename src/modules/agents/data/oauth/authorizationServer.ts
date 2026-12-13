import 'server-only'

import OAuth2Server from '@node-oauth/oauth2-server'

import { toAuthorizeParams } from '../../domain/oauth/authorizeRequest'
import {
  FORM_CONTENT_TYPE,
  OAUTH_ERROR_NAMES,
  OAUTH_LIFETIMES,
} from '../../domain/oauth/constants'
import type { AuthorizationServer, OAuthStores } from '../../domain/ports'
import { createOAuthModel } from './model'

const { Request, Response, OAuthError } = OAuth2Server

/** A refusal the library made with a standard OAuth error name, which may leave this site */
const standardRefusal = (error: unknown): InstanceType<typeof OAuthError> | null =>
  error instanceof OAuthError && OAUTH_ERROR_NAMES.has(error.name) ? error : null

/** The class name of what failed, never its message: a message can hold a token, an address or a query */
const failureName = (error: unknown): string => {
  const cause = (error as { inner?: Error }).inner ?? error
  return cause instanceof Error ? cause.name : 'unknown'
}

/**
 * The authorization-server port on the protocol engine, `@node-oauth/oauth2-server` (#1501,
 * #1926), set as strictly as it goes: PKCE is required and only S256 (`plain` is off by default), a
 * state is required, every use of a refresh token issues a new one, and no client has to send a
 * secret because each is a public client. Bearer tokens are never read from a query string. Its
 * model keeps what it remembers in the sign-in's stores, for the MCP address `resource`, with the
 * time from `now` (#1924). The library's own messages stay here: the core hears a standard OAuth
 * name, `server_error` or a class name.
 */
export function createAuthorizationServer(
  stores: OAuthStores,
  resource: string,
  now: () => Date,
): AuthorizationServer {
  const server = new OAuth2Server({
    model: createOAuthModel(stores, resource, now),
    accessTokenLifetime: OAUTH_LIFETIMES.accessSeconds,
    refreshTokenLifetime: OAUTH_LIFETIMES.refreshSeconds,
    authorizationCodeLifetime: OAUTH_LIFETIMES.codeSeconds,
    requirePKCE: true,
    allowEmptyState: false,
    alwaysIssueNewRefreshToken: true,
    requireClientAuthentication: { authorization_code: false, refresh_token: false },
    allowBearerTokensInQueryString: false,
  })

  return {
    async issueCode(request, grantee) {
      try {
        const code = await server.authorize(
          new Request({ headers: {}, method: 'GET', query: toAuthorizeParams(request), body: {} }),
          new Response(),
          { authenticateHandler: { handle: async () => grantee } },
        )
        return { ok: true, code: code.authorizationCode }
      } catch (error) {
        return { ok: false, error: standardRefusal(error)?.name ?? 'server_error' }
      }
    },

    async exchange(form) {
      try {
        const token = await server.token(
          new Request({
            // The library only asks that a form body exists; `form` was read from one by the route
            headers: { 'content-type': FORM_CONTENT_TYPE, 'content-length': '1' },
            method: 'POST',
            query: {},
            body: form,
          }),
          new Response(),
        )
        return {
          ok: true,
          tokens: {
            accessToken: token.accessToken,
            accessExpiresAt: token.accessTokenExpiresAt ?? null,
            refreshToken: token.refreshToken,
            scope: token.scope ?? [],
          },
        }
      } catch (error) {
        const refusal = standardRefusal(error)
        if (refusal) return { ok: false, status: refusal.code, error: refusal.name }
        return { ok: false, failure: failureName(error) }
      }
    },
  }
}
