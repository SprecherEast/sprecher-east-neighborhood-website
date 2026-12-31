import { createHash, randomBytes } from 'node:crypto'

import { MINIMAL_SCOPES } from '@/modules/agents'
import { getServerSideURL } from '@/platform/lib/getURL'
/*
 * What the tests of the connection pages and the token address share (#1501, #1929): the client an
 * admin registers, the request an AI tool sends for it, a browser's headers, and the approval as the
 * page hands it to its buttons. Each test file boots Payload itself.
 */

export const REDIRECT = 'https://claude.ai/api/mcp/auth_callback'

/** The headers of a browser opening a page: from the AI tool's site, or from this one */
export const BROWSER = {
  fromTheTool: {
    'sec-fetch-site': 'cross-site',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-dest': 'document',
  },
  fromThisSite: {
    'sec-fetch-site': 'same-origin',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-dest': 'document',
  },
} as const

/** The client an admin registers for the agent account `agent` */
export const clientFor = (agent: number) => ({
  name: 'Claude',
  agent,
  redirectUris: [{ uri: REDIRECT }],
  scopes: [...MINIMAL_SCOPES],
})

/** A PKCE pair: the verifier the tool keeps, and the challenge it sends */
export function pkcePair() {
  const verifier = randomBytes(32).toString('base64url')
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') }
}

/** The request the AI tool sends */
export const requestFor = (clientId: string, challenge: string) => ({
  response_type: 'code',
  client_id: clientId,
  redirect_uri: REDIRECT,
  code_challenge: challenge,
  code_challenge_method: 'S256',
  state: 'state-1',
  resource: `${getServerSideURL()}/api/mcp`,
})

/**
 * The approval as the page hands it to its buttons for the admin `adminId`, with Accounts' own reader, as the
 * page passes it (#1929)
 */
export async function approvalFor(adminId: number, query: Record<string, string>) {
  const { agentAccounts } = await import('@/modules/accounts/server')
  const { beginAuthorization } = await import('@/modules/agents/server')
  const viewer = { id: String(adminId), role: 'admin' } as const
  const begun = await beginAuthorization(query, new Headers(), viewer, agentAccounts)
  if (begun.kind !== 'consent') throw new Error('expected the approval')
  return { request: begun.view.request, ticket: begun.view.ticket }
}

/** The form's fields as the browser sends them: the pressed button's name and value */
export function pressed(decision: 'approve' | 'deny') {
  const form = new FormData()
  form.set('decision', decision)
  return form
}
