import { notFound, redirect } from 'next/navigation'
import type React from 'react'

interface Props {
  disableNotFound?: boolean
  /** Where the redirect editors set for this address leads, or `null` when none applies */
  target: string | null
}

/**
 * Follows the redirect for the address being rendered, at render time: sends the visitor to
 * `target`. With none, answers 404, unless `disableNotFound` (a page that exists renders it to
 * honour redirects set over it). `server.ts` looks the target up and draws this.
 */
export const PayloadRedirects: React.FC<Props> = ({ disableNotFound, target }) => {
  if (target) redirect(target)

  if (disableNotFound) return null

  notFound()
}
