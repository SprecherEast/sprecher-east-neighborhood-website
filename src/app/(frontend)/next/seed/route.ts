import { createLocalReq, getPayload } from 'payload'

import { seed } from '@/endpoints/seed'
import { getCurrentUser } from '@/modules/accounts/server'
import { roleMay } from '@/platform/lib'
import { isSeedEnabled } from '@/platform/lib/isSeedEnabled'
import config from '@payload-config'
import { headers } from 'next/headers'

export const maxDuration = 60 // This function can run for a maximum of 60 seconds

export async function POST(): Promise<Response> {
  // Off on the live site: the route doesn't exist there (#147)
  if (!isSeedEnabled()) {
    return new Response('Not found.', { status: 404 })
  }

  // The seed deletes nearly all content and creates a demo admin, so only admins may run it.
  // Accounts says who is asking and the kernel's rules decide; being signed in is not enough:
  // residents, editors and agents are refused (#140).
  const current = await getCurrentUser()
  if (!roleMay(current?.role, 'administer')) {
    return new Response('Action forbidden.', { status: 403 })
  }

  const payload = await getPayload({ config })

  // Payload's own user, only to hand to the seed's transaction below
  const { user } = await payload.auth({ headers: await headers() })

  try {
    // Create a Payload request object to pass to the Local API for transactions
    // At this point you should pass in a user, locale, and any other context you need for the Local API
    const payloadReq = await createLocalReq({ user: user ?? undefined }, payload)

    await seed({ payload, req: payloadReq })

    return Response.json({ success: true })
  } catch (e) {
    payload.logger.error({ err: e, message: 'Error seeding data' })
    return new Response('Error seeding data.', { status: 500 })
  }
}
