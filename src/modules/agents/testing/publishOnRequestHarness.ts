import { expect } from 'vitest'

import { OAUTH_CLIENTS } from '../domain/oauth/constants'
import type { Scope } from '../domain/scopes'
import { registerClient, signIn } from './oauthFlow'
import { bootPublishRule } from './publishRuleHarness'

/**
 * The publish rule's harness with the owner's Claude connection added, for the tests of publishing
 * on the owner's word (#1659): an OAuth access token signed in with every scope, the client
 * record that bounds it, and helpers to hold a suggestion and call the tools on the owner's word
 * (`setPictures` too, #1671, and `draftRevision`, #1488). Tests that use
 * it mock `next/cache`, since a published item refreshes the site's pages.
 */

type Tool = 'publishItem' | 'unpublishItem' | 'setPictures' | 'draftRevision'

export type PublishOnRequestHarness = Awaited<ReturnType<typeof bootPublishOnRequest>>

export async function bootPublishOnRequest() {
  const h = await bootPublishRule()
  const clientId = await registerClient(h.payload, h.admin, h.agent, {
    scopes: ['read', 'suggest', 'publish'],
  })
  const owner = (await signIn(h.payload, h.admin, clientId, 'read suggest publish')).body
    .access_token
  const { docs } = await h.payload.find({
    collection: OAUTH_CLIENTS,
    where: { clientId: { equals: clientId } },
    overrideAccess: true,
  })
  const record = docs[0]
  if (!record) throw new Error('The client was not registered')

  /** What the client's record allows; a token never gets more than its record (`grantFor`). */
  const setClientScopes = (scopes: Scope[]) =>
    h.payload.update({
      collection: OAUTH_CLIENTS,
      id: record.id,
      data: { scopes },
      user: h.admin,
      overrideAccess: false,
    })

  /** A suggestion held as a draft, as the agent stores it. */
  async function heldDraft(extra: Record<string, unknown> = {}) {
    const args = h.item(extra)
    const answer = await h.answerOf(args)
    expect(answer).toMatchObject({ status: 'created', published: false })
    return { id: answer.id, title: String(args.title), collection: String(args.collection) }
  }

  const call = (name: Tool, args: Record<string, unknown>, credential: string = owner) =>
    h.mcp.tool(name, args, credential)

  const answerOf = async (name: Tool, args: Record<string, unknown>) => {
    const result = await call(name, args)
    if (result.isError) throw new Error(`The call failed: ${result.text}`)
    return JSON.parse(result.text) as Record<string, unknown>
  }

  return { ...h, owner, setClientScopes, heldDraft, call, answerOf }
}
