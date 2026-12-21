'use client'

import { useLinkStatus } from 'next/link'
import { useEffect } from 'react'

import { beginNavigation } from './navigationPending.client'

/**
 * Placed inside every route link by `RouteLink` (#1966): while the link is loading its page, Next.js's
 * `useLinkStatus` says so, and this tells the progress bar. It draws nothing.
 */
export function LinkPending() {
  const { pending } = useLinkStatus()
  useEffect(() => (pending ? beginNavigation() : undefined), [pending])
  return null
}
