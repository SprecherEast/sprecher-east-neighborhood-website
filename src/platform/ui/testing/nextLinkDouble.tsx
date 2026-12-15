import type { ComponentProps } from 'react'

/**
 * A stand-in for `next/link` in tests that render links outside the router: a plain `<a>`, marked
 * `data-next-link`, that drops the router's `onNavigate`, and a `useLinkStatus` that never reports a page loading (#1966). Use it with
 * `vi.mock('next/link', async () => (await import('./testing/nextLinkDouble')).nextLinkDouble)`.
 */
export const nextLinkDouble = {
  default: ({
    href,
    onNavigate: _onNavigate,
    ...props
  }: ComponentProps<'a'> & { onNavigate?: unknown }) => <a data-next-link href={href} {...props} />,
  useLinkStatus: () => ({ pending: false }),
}
