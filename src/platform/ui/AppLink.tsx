import type NextLink from 'next/link'
import type { ComponentProps } from 'react'

import { RouteLink } from './RouteLink.client'

type AppLinkProps = ComponentProps<typeof NextLink> & { href: string }

/**
 * A link inside the site or on the page, which every other link is built from.
 * A route goes through `RouteLink`, so the page-move progress bar shows while the next page loads (#1966);
 * a link with a `#` part is a plain `<a>`, which the browser follows itself. In the page:
 * next/link scrolls to a fragment without moving focus, so a skip link through it would leave
 * keyboard users where they were. To another page, such as a tab of an article: when the open page
 * is from an earlier release, next/link loads the next one in full and drops the `#` part, so the
 * article opens on its first tab (#1844); the browser always keeps it, and shows its own loading
 * indicator. `Button`, `Link`, a card's title and the logo render through this; a lint rule keeps
 * every other `next/link` import out.
 */
export function AppLink({ children, ...props }: AppLinkProps) {
  if (!props.href.includes('#')) return <RouteLink {...props}>{children}</RouteLink>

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
