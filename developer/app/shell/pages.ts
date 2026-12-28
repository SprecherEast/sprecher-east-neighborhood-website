import { LayoutGrid, Network, type LucideIcon } from 'lucide-react'

export type DeveloperPage = {
  href: string
  /** The page's folder in `developer/app/`, which `useSelectedLayoutSegment` names while it is open */
  segment: string
  title: string
  description: string
  icon: LucideIcon
}

/** The developer pages, once: the header, the menu and the home page's panels all read this list. */
export const DEVELOPER_PAGES: readonly DeveloperPage[] = [
  {
    href: '/showcase/',
    segment: 'showcase',
    title: 'Component showcase',
    description: 'Every shared piece of the site, in light and dark.',
    icon: LayoutGrid,
  },
  {
    href: '/map/',
    segment: 'map',
    title: 'System map',
    description: 'How the application and our way of working fit together.',
    icon: Network,
  },
]
