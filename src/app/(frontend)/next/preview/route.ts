import { draftMode } from 'next/headers'
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'

import { getCurrentUser } from '@/modules/accounts/server'
import { roleMay } from '@/platform/lib'
import { logServerFailure } from '@/platform/service'

const REFUSED = 'You are not allowed to preview this page'

/**
 * Turns on editor preview (draft mode) and opens the page. Who is asking comes from Accounts,
 * which counts only an account from the users collection, so an MCP API key or OAuth token never
 * turns it on (#336); the kernel's permission rules decide who may (#1859).
 */
export async function GET(req: NextRequest): Promise<Response> {
  const { searchParams } = new URL(req.url)

  const path = searchParams.get('path')
  const collection = searchParams.get('collection')
  const slug = searchParams.get('slug')
  const previewSecret = searchParams.get('previewSecret')

  if (previewSecret !== process.env.PREVIEW_SECRET) {
    return new Response(REFUSED, { status: 403 })
  }

  if (!path || !collection || !slug) {
    return new Response('Insufficient search params', { status: 404 })
  }

  if (!path.startsWith('/')) {
    return new Response('This endpoint can only be used for relative previews', { status: 500 })
  }

  let user

  try {
    user = await getCurrentUser()
  } catch (error) {
    logServerFailure('Checking who may preview', error)
    return new Response(REFUSED, { status: 403 })
  }

  const draft = await draftMode()

  // Draft mode makes pages read with access overridden, so only staff may turn it on (#140)
  if (!roleMay(user?.role, 'editContent')) {
    draft.disable()
    return new Response(REFUSED, { status: 403 })
  }

  draft.enable()

  redirect(path)
}
