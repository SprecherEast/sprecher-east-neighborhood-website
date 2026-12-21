'use client'

import NextLink from 'next/link'
import type { ComponentProps } from 'react'

import { LinkPending } from './LinkPending.client'
import { followNavigation } from './navigationPending.client'

type RouteLinkProps = ComponentProps<typeof NextLink> & { href: string }

/**
 * `next/link` that tells the page-move progress bar about its page (#1966), used by `AppLink` for
 * every route. Two signals, because neither covers every link: `LinkPending` reports Next.js's own
 * status while the link is on screen, and the tap itself starts a move that ends when the address
 * changes, for a link that leaves the screen as it is tapped (the phone menu closes at once, before
 * Next.js marks the link as loading). A move the caller's own `onNavigate` cancels starts nothing,
 * and neither does a tap on a link to the page already open.
 */
export function RouteLink({ children, onNavigate, ...props }: RouteLinkProps) {
  return (
    <NextLink
      {...props}
      onNavigate={(event) => {
        let cancelled = false
        onNavigate?.({
          preventDefault: () => {
            cancelled = true
            event.preventDefault()
          },
        })
        if (!cancelled) followNavigation(window.location.href, props.href, Date.now())
      }}
    >
      {children}
      <LinkPending />
    </NextLink>
  )
}
