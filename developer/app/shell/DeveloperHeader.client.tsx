'use client'

import { Menu } from 'lucide-react'
import { useSelectedLayoutSegment } from 'next/navigation'
import React, { useEffect, useRef, useState } from 'react'

// The site's own logo. It has no public entry, and copying it would let the two drift (#2152 moves it to the kit)
import { LogoLink } from '@/modules/site/ui/Logo'
import { Button, Link } from '@/platform/ui'
import { cn } from '@/platform/ui/cn'
import { Dialog } from '@/platform/ui/Dialog.client'
import { Text } from '@/platform/ui/Text'

import { useMediaQuery } from '../map/useMediaQuery'
import type { NavGroup } from './filterNav'
import { DEVELOPER_PAGES } from './pages'
import { ShowcaseNav } from './ShowcaseNav.client'
import { ThemeToggle } from './ThemeToggle.client'

/** The site header's bar (`SiteHeaderBar.client.tsx`); a test fails when the two differ */
export const HEADER_BAR =
  'sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-md'
/** The theme's `lg`, where the links stand in the bar and the side navigation beside the page */
export const WIDE_QUERY = '(min-width: 60rem)'

const SHOWCASE = 'showcase'
const LINKS = [{ href: '/', segment: null, title: 'Home' }, ...DEVELOPER_PAGES]

/** The links to the developer pages: a row in the bar, a list in the menu. */
function PageLinks({
  stacked = false,
  onNavigate,
}: {
  stacked?: boolean
  onNavigate?: () => void
}) {
  const segment = useSelectedLayoutSegment()
  return (
    <nav
      aria-label="Main"
      className={stacked ? 'flex flex-col gap-1' : 'ml-auto hidden items-center gap-1 lg:flex'}
    >
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          variant="nav"
          size={stacked ? 'md' : 'sm'}
          current={segment === link.segment}
          onClick={onNavigate}
        >
          {link.title}
        </Link>
      ))}
    </nav>
  )
}

export type DeveloperHeaderProps = {
  /** The showcase's side navigation, for the menu */
  groups: NavGroup[]
  /** The folder the pages are served from, empty on the published site (`next.config.mjs`) */
  basePath: string
}

/**
 * The developer pages' header: the site's bar and logo, the links to the pages, and the light and dark switch at its
 * right end. Below `lg` a menu button at the left end opens a slide-out menu with the same links and the showcase's
 * side navigation.
 */
export function DeveloperHeader({ groups, basePath }: DeveloperHeaderProps) {
  const [open, setOpen] = useState(false)
  const segment = useSelectedLayoutSegment()
  const wide = useMediaQuery(WIDE_QUERY)
  // The component a link in the menu leads to: focus goes there as the menu closes, not back to the button
  const jumpedTo = useRef<string | null>(null)
  const close = () => setOpen(false)

  // Another page (the browser's back button too) and a screen as wide as the bar's own links close the menu
  useEffect(close, [segment, wide])

  return (
    <header className={cn(HEADER_BAR, 'h-(--header-height) shadow-sm')}>
      <div className="container flex h-full items-center gap-2">
        <Dialog
          open={open}
          onOpenChange={setOpen}
          title="Menu"
          hideTitle
          closeLabel="Close menu"
          placement="drawer"
          start={<LogoLink onClick={close} />}
          trigger={
            // Set back by its own padding, so the icon starts at the page's left edge
            <Button variant="ghost" size="icon" className="-ml-3 lg:hidden" aria-label="Open menu">
              <Menu aria-hidden="true" />
            </Button>
          }
          onCloseFocus={(event) => {
            const place = jumpedTo.current && document.getElementById(jumpedTo.current)
            jumpedTo.current = null
            if (!place) return
            event.preventDefault()
            place.focus({ preventScroll: true })
          }}
        >
          <div className="px-4 py-4">
            <PageLinks stacked onNavigate={close} />
            <Text variant="label" as="h2" className="mt-6 mb-3 px-3">
              Components
            </Text>
            <ShowcaseNav
              groups={groups}
              page={segment === SHOWCASE ? '' : `${basePath}/${SHOWCASE}/`}
              onNavigate={(id) => {
                jumpedTo.current = id
                close()
              }}
            />
          </div>
        </Dialog>
        <LogoLink />
        <PageLinks />
        <ThemeToggle className="max-lg:ml-auto lg:ml-4" />
      </div>
    </header>
  )
}
