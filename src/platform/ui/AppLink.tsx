import NextLink from 'next/link'
import type { ComponentProps } from 'react'

import { LinkPending } from './LinkPending.client'

type AppLinkProps = ComponentProps<typeof NextLink> & { href: string }

/**
 * `next/link` for routes, a plain `<a>` for in-page `#` links. next/link scrolls to a fragment
 * without moving focus, so a skip link through it would leave keyboard users where they were.
 * Every route link carries `LinkPending`, so the page-move progress bar shows while its page loads
 * (#1966). `Button`, `Link`, a card's title and the logo render through this; a lint rule keeps
 * every other `next/link` import out.
 */
export function AppLink({ children, ...props }: AppLinkProps) {
  if (!props.href.startsWith('#'))
    return (
      <NextLink {...props}>
        {children}
        <LinkPending />
      </NextLink>
    )

  // Router-only options mean nothing to the browser; keep them off the <a>
  const {
    prefetch: _prefetch,
    replace: _replace,
    scroll: _scroll,
    shallow: _shallow,
    passHref: _passHref,
    legacyBehavior: _legacyBehavior,
    locale: _locale,
    onNavigate: _onNavigate,
    ...anchor
  } = props
  return <a {...anchor}>{children}</a>
}
