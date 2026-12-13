import { describe, expect, it } from 'vitest'

import type { Viewer } from '@/platform/lib'

import { approvePath } from '../../domain/oauth/approveLink'
import { CONNECTION_REFUSED } from '../../domain/oauth/constants'
import { CLIENT, NOW, pageStores, requestParams, SITE } from '../../testing/signInPages'
import { beginAuthorization, continueAuthorization } from './beginAuthorization'

/**
 * The two pages of a connection (#1501), on the fakes (#1925): the first shows only who is asking
 * and passes the request on; the approval asks a visitor to sign in, shows nothing to anyone but an
 * admin, and gives the admin a ticket for exactly the request shown.
 */

const ADMIN: Viewer = { id: '1', role: 'admin' }

/** The request the checks pass on for `requestParams()` */
const CHECKED_REQUEST = {
  clientId: CLIENT.clientId,
  redirectUri: CLIENT.redirectUris[0] ?? '',
  state: 'state-1',
  codeChallenge: 'c'.repeat(43),
  resource: SITE.resource,
  scope: 'read suggest',
}

const begin = (viewer: Viewer | null, stores = pageStores(), params = requestParams()) =>
  beginAuthorization(stores, SITE, params, new Headers(), viewer, NOW)

describe('continueAuthorization', () => {
  it('shows only the tool and where it returns to, and links on to the approval', async () => {
    const continuing = await continueAuthorization(
      pageStores().clients,
      SITE,
      requestParams(),
      new Headers(),
      NOW,
    )
    if (continuing.kind !== 'continue') throw new Error('Expected the way on')
    expect(Object.keys(continuing).sort()).toEqual(['clientName', 'kind', 'next', 'redirectHost'])
    expect(continuing).toMatchObject({ clientName: 'Claude', redirectHost: 'claude.ai' })
    expect(continuing.next).toBe(approvePath(CHECKED_REQUEST))
  })

  it('passes a refusal on as it is', async () => {
    const params = requestParams({ client_id: 'mcp_nobody' })
    expect(
      await continueAuthorization(pageStores().clients, SITE, params, new Headers(), NOW),
    ).toEqual({ kind: 'refused', message: CONNECTION_REFUSED })
  })
})

describe('beginAuthorization', () => {
  it('sends a visitor to sign in and back to this same request', async () => {
    expect(await begin(null)).toEqual({
      kind: 'sign-in-needed',
      returnTo: approvePath(CHECKED_REQUEST),
    })
  })

  it.each(['editor', 'guest', 'resident', 'agent'] as const)(
    'shows a signed-in %s no approval',
    async (role) => {
      expect(await begin({ id: '2', role })).toEqual({ kind: 'admin-needed' })
    },
  )

  it("shows an admin the approval, with the agent's name and a ticket for this admin", async () => {
    const stores = pageStores()
    const begun = await begin(ADMIN, stores)
    if (begun.kind !== 'consent') throw new Error('Expected the approval')
    const { view } = begun
    expect(Object.keys(view).sort()).toEqual([
      'agentName',
      'clientName',
      'redirectHost',
      'request',
      'ticket',
    ])
    expect(view).toMatchObject({ clientName: 'Claude', redirectHost: 'claude.ai' })
    expect(view.agentName).toBe('scout')
    expect(stores.tickets.accepts(view.ticket, view.request, ADMIN.id, NOW)).toBe(true)
    expect(stores.tickets.accepts(view.ticket, view.request, '2', NOW)).toBe(false)
  })

  it('shows no name for an agent account that has none', async () => {
    const begun = await begin(ADMIN, pageStores({ agentName: null }))
    expect(begun).toMatchObject({ kind: 'consent', view: { agentName: null } })
  })

  it('checks the request again before anything, for an admin too', async () => {
    const stores = pageStores()
    const params = requestParams({ redirect_uri: 'https://evil.test/cb' })
    expect(await begin(ADMIN, stores, params)).toEqual({
      kind: 'refused',
      message: CONNECTION_REFUSED,
    })
    expect(await begin(null, stores, params)).toEqual({
      kind: 'refused',
      message: CONNECTION_REFUSED,
    })
  })
})
