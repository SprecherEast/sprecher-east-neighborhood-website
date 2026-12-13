import 'server-only'

import configPromise from '@payload-config'
import { getPayload, type Payload } from 'payload'

import type { ItemId } from '@/platform/lib'
import { getServerSideURL } from '@/platform/lib/getURL'
import { toStoredId } from '@/platform/payload/storedId'

import { accountById } from '../../domain/oauth/queries'
import { mcpResource, siteOrigin } from '../../domain/oauth/resource'

/** What every OAuth request needs: Payload, this site's address and the MCP address (the audience). */
export async function getOAuthContext(): Promise<{
  payload: Payload
  origin: string
  resource: string
}> {
  const origin = siteOrigin(getServerSideURL())
  return { payload: await getPayload({ config: configPromise }), origin, resource: mcpResource(origin) }
}

/** A person's display name for the consent page, or null (never an email address, nor for an id no account has). */
export async function findAccountName(payload: Payload, userId: ItemId): Promise<string | null> {
  const stored = toStoredId(userId)
  if (stored === null) return null
  const user = await payload.findByID({ ...accountById(stored), select: { name: true } }).catch(() => null)
  return user?.name ?? null
}
