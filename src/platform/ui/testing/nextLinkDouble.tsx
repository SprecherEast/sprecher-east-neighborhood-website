import type { ComponentProps } from 'react'

/**
 * A stand-in for `next/link` in tests that render links outside the router: a plain `<a>`, marked
 * `data-next-link`, and a `useLinkStatus` that never reports a page loading (#1966). Use it with
 * `vi.mock('next/link', async () => (await import('./testing/nextLinkDouble')).nextLinkDouble)`.
 */
export const nextLinkDouble = {
  default: ({ href, ...props }: ComponentProps<'a'>) => <a data-next-link href={href} {...props} />,
  useLinkStatus: () => ({ pending: false }),
}
