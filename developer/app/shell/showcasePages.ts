import { hasOwnPage, pageHref, type ShowcaseComponent, type ShowcaseGroup } from './showcaseIndex'

/** One page of the showcase: a component with a lot to show, or the rest of its group together. */
export type ShowcasePage = {
  slug: string
  href: string
  title: string
  /** The component whose page it is; null on the page a group's smaller components share */
  own: ShowcaseComponent | null
  /** The components with examples on it */
  shown: ShowcaseComponent[]
  /** The components that have no example yet, named at its end */
  waiting: ShowcaseComponent[]
}

/** A group's pages: one for each component with enough to show, then the one the others share, if any are left. */
export function pagesOf({ slug, title, components }: ShowcaseGroup): ShowcasePage[] {
  const pages: ShowcasePage[] = components.filter(hasOwnPage).map((own) => ({
    slug: own.id,
    href: own.href,
    title: own.name,
    own,
    shown: [own],
    waiting: [],
  }))
  const rest = components.filter((component) => !hasOwnPage(component))
  if (rest.length === 0) return pages
  return [
    ...pages,
    {
      slug,
      href: pageHref(slug),
      title: pages.length > 0 ? `More ${title.toLowerCase()}` : title,
      own: null,
      shown: rest.filter(({ examples }) => examples.length > 0),
      waiting: rest.filter(({ examples }) => examples.length === 0),
    },
  ]
}
