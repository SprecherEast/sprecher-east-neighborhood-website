import type { ConsentRequest } from '../domain/oauth/consent'
import type { Grantee } from '../domain/oauth/types'
import type { AuthorizationServer, CodeIssued, Exchanged, IssuedTokens } from '../domain/ports'

/*
 * The authorization server in memory, for the approval's and the token address's use-case tests
 * (#1926). It runs no protocol: it issues predictable codes and tokens, or the refusal it was told
 * to give, and keeps what it was asked, so a test can say whether the use case reached it and with
 * what. The protocol itself is proven on Payload with the real library (`*.payload.test.ts`).
 */

type Refusal<T> = Extract<T, { ok: false }>

/** What the fake was asked, in order. */
export type FakeAuthorizationServer = AuthorizationServer & {
  readonly codesAsked: { request: ConsentRequest; grantee: Grantee }[]
  readonly formsAsked: Record<string, string | undefined>[]
}

/** The tokens the fake gives for the `n`th exchange: an access token that ends at `expiresAt`. */
export const fakeTokens = (n: number, expiresAt: Date | null): IssuedTokens => ({
  accessToken: `sea_access-${n}`,
  accessExpiresAt: expiresAt,
  refreshToken: `sea_refresh-${n}`,
  scope: ['read', 'suggest'],
})

export function fakeAuthorizationServer({
  refuseCode,
  refuseExchange,
  accessExpiresAt = null,
}: {
  /** Refuses every code with this answer */
  refuseCode?: Refusal<CodeIssued>
  /** Refuses every exchange with this answer */
  refuseExchange?: Refusal<Exchanged>
  /** When the access tokens it gives stop working */
  accessExpiresAt?: Date | null
} = {}): FakeAuthorizationServer {
  const codesAsked: FakeAuthorizationServer['codesAsked'] = []
  const formsAsked: FakeAuthorizationServer['formsAsked'] = []
  return {
    codesAsked,
    formsAsked,
    async issueCode(request, grantee) {
      codesAsked.push({ request: { ...request }, grantee: { ...grantee } })
      return refuseCode ?? { ok: true, code: `code-${codesAsked.length}` }
    },
    async exchange(form) {
      formsAsked.push({ ...form })
      return refuseExchange ?? { ok: true, tokens: fakeTokens(formsAsked.length, accessExpiresAt) }
    },
  }
}
