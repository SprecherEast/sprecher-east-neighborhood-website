import { TOKEN_PREFIX, type TokenKind } from './constants'

/** Which kind of credential this is, from its prefix; `null` for an API key or anything else. */
export function tokenKindOf(token: string): TokenKind | null {
  const found = (Object.keys(TOKEN_PREFIX) as TokenKind[]).find((kind) =>
    token.startsWith(TOKEN_PREFIX[kind]),
  )
  return found ?? null
}
