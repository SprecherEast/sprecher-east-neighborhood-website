import NextLink from 'next/link'
import type { ComponentProps } from 'react'

type AppLinkProps = ComponentProps<typeof NextLink> & { href: string }

/**
 * `next/link` for routes, a plain `<a>` for any link with a `#` part, which the browser follows
 * itself. In the page: next/link scrolls to a fragment without moving focus, so a skip link through
 * it would leave keyboard users where they were. To another page, such as a tab of an article: when
 * the open page is from an earlier release, next/link loads the next one in full and drops the `#`
 * part, so the article opens on its first tab (#1844); the browser always keeps it.
 * `Button` and `Link` render through this; nothing else needs it.
 */
export function AppLink(props: AppLinkProps) {
  if (!props.href.includes('#')) return <NextLink {...props} />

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
  return <a {...anchor} />
}
