import { type HeaderNavLink, toPathname } from '../domain/nav'

/** The Contact page: the header's own Contact button and the footer's "Contact us" open it. */
export const CONTACT_PATH = '/contact'

// The header always shows a Contact button, so a CMS "Contact" nav item would appear twice
const HEADER_BUTTON_PATHS = new Set([CONTACT_PATH])

/** True for a page the header links to with its own button, so the nav leaves it out. */
export function isHeaderButtonPath(href: string): boolean {
  return HEADER_BUTTON_PATHS.has(toPathname(href))
}

/** The editors' nav items, without the ones for a page the header has its own button for. */
export function withoutHeaderButtons(links: HeaderNavLink[]): HeaderNavLink[] {
  return links.filter(({ href }) => !isHeaderButtonPath(href))
}
