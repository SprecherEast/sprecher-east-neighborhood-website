import {
  OAUTH_GRANTS,
  REFUSED_DESCRIPTION,
  TOKEN_ANSWER_HEADERS,
  TOO_MANY_REQUESTS,
} from '../../domain/oauth/constants'
import { resourceMatches } from '../../domain/oauth/resource'
import { tokenError, type TokenAnswer } from '../../domain/oauth/tokenAnswer'
import type { SiteAddresses } from '../../domain/oauth/types'
import type { AuthorizationServer } from '../../domain/ports'
import { createConnectionLimit } from './connectionLimit'

// In memory, as the MCP limits are: the site runs as one process
const allows = createConnectionLimit()

type TokenForm = Record<string, string | string[] | undefined>

/** RFC 6749 section 3.2: a parameter is sent once */
const eachFieldOnce = (form: TokenForm): form is Record<string, string | undefined> =>
  !Object.values(form).some(Array.isArray)

/**
 * The token address (#1501): refuses a field sent twice, then trades an authorization code (with
 * its PKCE verifier) or a refresh token for new tokens, through the authorization server (#1926).
 * Before it: a limit per connection; only the two grants we offer; and a `resource`, when the
 * client sends one, must be the MCP address. After it: only plain OAuth error names leave, never a
 * server or database message, and nothing is cached. `form` holds the form fields, `headers` the
 * request's; `now` is the caller's clock, read for the limit and again once the tokens are made,
 * for how long the access token has left; `log` takes the class name of an unexpected failure.
 */
export async function exchangeToken(
  { authorizationServer }: { authorizationServer: Pick<AuthorizationServer, 'exchange'> },
  site: SiteAddresses,
  form: TokenForm,
  headers: Headers,
  now: () => Date,
  log: (failure: string) => void,
): Promise<TokenAnswer> {
  if (!allows(headers, now().getTime())) {
    return tokenError(429, 'invalid_request', TOO_MANY_REQUESTS)
  }
  // A repeated field is refused here, as the server would fail on it with an error of its own
  if (!eachFieldOnce(form)) return tokenError(400, 'invalid_request', 'Send each field once.')
  const grant = form.grant_type
  if (typeof grant !== 'string' || !(OAUTH_GRANTS as readonly string[]).includes(grant)) {
    return tokenError(400, 'unsupported_grant_type', 'Use authorization_code or refresh_token.')
  }
  const { resource } = site
  if (form.resource !== undefined && !resourceMatches(String(form.resource), resource)) {
    return tokenError(400, 'invalid_target', `The resource must be ${resource}.`)
  }
  const exchanged = await authorizationServer.exchange(form)
  if (exchanged.ok) {
    const { tokens } = exchanged
    return {
      status: 200,
      headers: TOKEN_ANSWER_HEADERS,
      body: {
        access_token: tokens.accessToken,
        token_type: 'Bearer',
        expires_in: Math.max(
          0,
          Math.floor(((tokens.accessExpiresAt?.getTime() ?? 0) - now().getTime()) / 1000),
        ),
        refresh_token: tokens.refreshToken,
        scope: tokens.scope.join(' '),
      },
    }
  }
  if ('failure' in exchanged) {
    // The class name only: a message can hold a token, an address or a query
    log(exchanged.failure)
    return tokenError(500, 'server_error', 'The server could not finish the request.')
  }
  return tokenError(
    exchanged.status,
    exchanged.error,
    exchanged.error === 'invalid_grant' ? 'The grant is not valid.' : REFUSED_DESCRIPTION,
  )
}
