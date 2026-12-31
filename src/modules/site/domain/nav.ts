/** One link: where it goes, what it says, and whether it leaves the site. */
export type NavLink = { href: string; label: string; external: boolean }

/** One item of the header's nav: a link, or, with `children`, a menu that opens to those links. */
export type HeaderNavLink = NavLink & { children?: NavLink[] }

/**
 * The footer's links, and the forum's address as the editors stored it (`null` for none):
 * `toForumUrl` (`forum.ts`) decides whether it may be linked.
 */
export type FooterContent = { links: NavLink[]; forumAddress: string | null }

/** The path of an address, without its query, fragment or trailing slashes (`/` stays `/`). */
export function toPathname(value: string): string {
  const [pathOnly] = value.split(/[?#]/)
  if (!pathOnly) return ''
  if (pathOnly === '/') return '/'
  return pathOnly.replace(/\/+$/, '')
}

/** True when a nav link to `href` is for the page at `pathname` or the section it is in. */
export function isActivePath(pathname: string, href: string): boolean {
  const current = toPathname(pathname)
  const target = toPathname(href)
  if (!target || !target.startsWith('/')) return false
  return current === target || (target !== '/' && current.startsWith(target + '/'))
}
