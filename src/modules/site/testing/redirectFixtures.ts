import type { LinkedItem } from '../domain/redirect'
import type { FakeRedirects } from './inMemoryRedirectStore'

/*
 * What the redirect tests share, written once (#1917): the contract suite, the use case's tests
 * and the composition root's test read these instead of each spelling its own.
 */

/** The address a redirect starts at. */
export const OLD_ADDRESS = '/old'

/** An address an editor typed, on the site, and one off it. */
export const TYPED_ADDRESS = '/new'
export const OFF_SITE_ADDRESS = 'https://example.org/x'

/** A published page a redirect leads to: its slug and its address. */
export const ABOUT_SLUG = 'about'
export const ABOUT_ADDRESS = `/${ABOUT_SLUG}`

/** The About page as the fake names it, with an id the fake gave. */
export const ABOUT_PAGE: LinkedItem = { type: 'page', id: '5' }

/** The fake holding one redirect, from `OLD_ADDRESS` to the About page, published at its address. */
export const OLD_TO_ABOUT: FakeRedirects = {
  redirects: [{ from: OLD_ADDRESS, to: { kind: 'item', item: ABOUT_PAGE } }],
  items: [{ ...ABOUT_PAGE, address: ABOUT_ADDRESS }],
}
