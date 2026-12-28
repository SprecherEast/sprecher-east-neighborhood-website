import { createHash, randomBytes } from 'node:crypto'

import type { Payload } from 'payload'

import { bootPayload, createAccount } from '@/platform/payload/testing/inMemoryPayload'

import { ACCOUNTS_COLLECTION, type Viewer } from '@/platform/lib'
import { getServerSideURL } from '@/platform/lib/getURL'
import { toItemId } from '@/platform/payload/storedId'
import type { Account } from '@/platform/payload/testing/inMemoryPayload'

import { hashToken } from '../data/oauth/secrets'
import type { AccountReader } from '../domain/agentAccounts'
import type { RawParams } from '../domain/oauth/authorizeRequest'
import type { ConsentRequest } from '../domain/oauth/consent'
import { OAUTH_CLIENTS, OAUTH_TOKENS, type TokenKind } from '../domain/oauth/constants'
import { mcpResource, siteAddressesOf } from '../domain/oauth/resource'
import { SCOPES, type Scope } from '../domain/scopes'
import type { Decision } from '../application/oauth/decideConsent'

/**
 * Helpers for the tests that run the OAuth sign-in against Payload on an in-memory database
 * (#1501): register a client as an admin, ask for a connection as an AI tool would, approve it
 * as an admin, and trade the code for tokens. The pages and the token address run as `server.ts`
 * binds them, and the approval as `actions.ts` binds it (#1925, #1926). They are imported when
 * called, because the Payload config they reach must load after `bootPayload` has set the test
 * environment.
 */

/**
 * The accounts as stored now, in place of Accounts' own reader, which only the app shell may hand in
 * (#1929). The app shell's tests run the real one: the page in `connection.payload.test.tsx` and the
 * token address in `token/token.payload.test.ts`, both in `src/app/(frontend)/oauth/`.
 */
export const storedAccounts = async (): Promise<AccountReader> => {
  const payload = await (await import('../data/adapter')).agentsAdapter.storage()
  return {
    async find(id) {
      const account = await payload.findByID({
        collection: ACCOUNTS_COLLECTION,
        id: Number(id),
        depth: 0,
        disableErrors: true,
        overrideAccess: true,
      })
      return account && { name: account.name ?? null, isAgent: account.role === 'agent' }
    },
  }
}

export const begin = async (params: RawParams, viewer: Viewer | null, headers = new Headers()) =>
  (await import('../server')).beginAuthorization(params, headers, viewer, await storedAccounts())
export const continueFrom = async (params: RawParams, headers = new Headers()) =>
  (await import('../server')).continueAuthorization(params, headers)
export async function decide(
  request: ConsentRequest,
  ticket: string,
  decision: Decision,
  viewer: Viewer | null,
) {
  const { agentsAdapter } = await import('../data/adapter')
  const storage = await agentsAdapter.storage()
  const site = siteAddressesOf(getServerSideURL())
  const ports = {
    clients: agentsAdapter.oauthStores(storage).clients,
    tickets: agentsAdapter.consentTickets(storage),
    authorizationServer: agentsAdapter.authorizationServer(storage, site.resource),
  }
  const { decideConsent } = await import('../application/oauth/decideConsent')
  return decideConsent(ports, site, request, ticket, decision, viewer, new Date())
}

export const REDIRECT = 'https://claude.ai/api/mcp/auth_callback'
export const RESOURCE = mcpResource(getServerSideURL())

export const pkce = () => {
  const verifier = randomBytes(32).toString('base64url')
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') }
}

/** An account as the approval page sees it signed in */
export const viewerOf = (account: Account): Viewer => ({
  id: toItemId(account.id),
  role: account.role,
})

/** Registers a client as the admin does in Admin, and gives its ID. */
export async function registerClient(
  payload: Payload,
  admin: Account,
  agent: Account,
  over: {
    redirectUris?: string[]
    enabled?: boolean
    name?: string
    scopes?: Scope[]
    expiresAt?: string
  } = {},
): Promise<string> {
  const client = await payload.create({
    collection: OAUTH_CLIENTS,
    data: {
      name: over.name ?? 'Claude',
      agent: agent.id,
      enabled: over.enabled ?? true,
      // What a key has unless a test names others; publish (#1502) only where a test asks for it
      scopes: over.scopes ?? ['read', 'suggest'],
      expiresAt: over.expiresAt,
      redirectUris: (over.redirectUris ?? [REDIRECT]).map((uri) => ({ uri })),
    },
    user: admin,
    overrideAccess: false,
  })
  return client.clientId ?? ''
}

export const authorizeParams = (
  clientId: string,
  challenge: string,
  over: Record<string, string | string[] | undefined> = {},
) => ({
  response_type: 'code',
  client_id: clientId,
  redirect_uri: REDIRECT,
  code_challenge: challenge,
  code_challenge_method: 'S256',
  state: 'state-1',
  resource: RESOURCE,
  ...over,
})

/** The consent page for these parameters, approved by `admin`: the redirect back, or why not. */
export async function approve(
  params: Record<string, string | string[] | undefined>,
  admin: Account,
) {
  const begun = await begin(params, viewerOf(admin))
  if (begun.kind !== 'consent') return begun
  return decide(begun.view.request, begun.view.ticket, 'approve', viewerOf(admin))
}

/** The one document a test's query must have found, or a failure that says so. */
export function onlyDoc<T>(result: { docs: T[] }): T {
  const [doc] = result.docs
  if (doc === undefined) throw new Error('The query found nothing')
  return doc
}

/** The stored row of a token of this kind, found as the store finds it: by its hash. */
export const storedToken = async (payload: Payload, kind: TokenKind, token: string) =>
  onlyDoc(
    await payload.find({
      collection: OAUTH_TOKENS,
      where: { tokenHash: { equals: hashToken(token, payload.secret) }, kind: { equals: kind } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    }),
  )

export const codeFrom = (url: string): string => new URL(url).searchParams.get('code') ?? ''

export type TokenBody = {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  token_type?: string
  scope?: string
  error?: string
}

export const exchange = async (
  form: Record<string, string | string[]>,
  headers = new Headers(),
  accounts?: AccountReader,
) => {
  const { exchangeToken } = await import('../server')
  const answer = await exchangeToken(form, headers, accounts ?? (await storedAccounts()))
  return { ...answer, body: answer.body as TokenBody }
}

/** Runs the whole flow for a registered client: approve, then trade the code. */
export async function signIn(
  payload: Payload,
  admin: Account,
  clientId: string,
  scope: string = SCOPES.join(' '),
) {
  const { verifier, challenge } = pkce()
  const decided = await approve(authorizeParams(clientId, challenge, { scope }), admin)
  if (decided.kind !== 'redirect') throw new Error('The approval was refused')
  const code = codeFrom(decided.url)
  const answer = await exchange({
    grant_type: 'authorization_code',
    client_id: clientId,
    code,
    code_verifier: verifier,
    redirect_uri: REDIRECT,
  })
  const body = answer.body
  if (!body.access_token || !body.refresh_token) throw new Error('The sign-in gave no tokens')
  const tokens = { ...body, access_token: body.access_token, refresh_token: body.refresh_token }
  return { ...answer, body: tokens, code, verifier }
}

/** Boots Payload with an admin, an agent account and one registered client. */
export async function bootOAuth() {
  const { payload } = await bootPayload()
  const admin = await createAccount(payload, 'admin', 'ana')
  const agent = await createAccount(payload, 'agent', 'scout')
  const clientId = await registerClient(payload, admin, agent)
  return { payload, admin, agent, clientId }
}
