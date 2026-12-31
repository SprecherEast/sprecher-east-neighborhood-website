'use client'

import { Search } from 'lucide-react'
import { usePathname } from 'next/navigation'
import React, { useEffect, useMemo, useRef, useState } from 'react'

import { Field, Link } from '@/platform/ui'
import { cn } from '@/platform/ui/cn'
import { Disclosure } from '@/platform/ui/Disclosure'

import { bestMatch, filterNav, type NavGroup, type NavTarget } from './filterNav'

export type ShowcaseNavProps = {
  groups: NavGroup[]
  /** Called with the id of the place a followed link leads to, for example to close the menu around it */
  onNavigate?: (id: string) => void
}

const resultText = (groups: NavGroup[]) => {
  const found = groups.reduce((sum, group) => sum + group.components.length, 0)
  return found === 0
    ? 'Nothing matches. Try a shorter word.'
    : `${found} component${found === 1 ? '' : 's'} found`
}

const withSlash = (path: string) => (path.endsWith('/') ? path : `${path}/`)

/**
 * The showcase's side navigation: its groups and their components, with the open page's group open. A component that has
 * the page to itself is marked.
 * A search box filters them as the reader types and shows the configurations it finds too; Enter goes to the best
 * match. It stands in the rail beside the showcase on a wide screen and in the header's menu on a small one.
 */
export function ShowcaseNav({ groups, onNavigate }: ShowcaseNavProps) {
  const page = withSlash(usePathname())
  const [query, setQuery] = useState('')
  const nav = useRef<HTMLElement>(null)
  const shown = useMemo(() => filterNav(groups, query), [groups, query])
  const searching = query.trim() !== ''

  // The list scrolls by itself, so the open page's component may start below its edge
  useEffect(() => {
    nav.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [page])

  const target = ({ id, href }: NavTarget) => ({
    href,
    onClick: () => onNavigate?.(id),
  })
  const followBest = () => {
    const best = bestMatch(shown, query)
    // By its end: the page may be served from a folder, which the drawn address starts with
    if (best) nav.current?.querySelector<HTMLAnchorElement>(`a[href$="${best.href}"]`)?.click()
  }
  const holdsPage = (group: NavGroup) =>
    group.href === page || group.components.some(({ href }) => href === page)

  return (
    <nav ref={nav} aria-label="Components">
      {/* Stays at the top of whatever scrolls the list: the rail, or the menu */}
      <div className="sticky top-0 z-10 bg-background pb-3">
        <Field label="Find a component" hideLabel>
          <Field.Input
            type="search"
            value={query}
            placeholder="Find a component"
            leadingIcon={<Search aria-hidden="true" />}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') followBest()
            }}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <p
          role="status"
          className={cn('mt-3 px-3 text-sm text-muted-foreground', !searching && 'sr-only')}
        >
          {searching && resultText(shown)}
        </p>
      </div>
      <ul className="space-y-1">
        {shown.map((group) => {
          const open = searching || holdsPage(group)
          return (
            // A new key opens every group a search leaves, also one the reader closed. Following a link keeps the key,
            // so the link that was followed keeps focus
            <li key={`${group.slug}|${searching}`}>
              <Disclosure variant="nav" summary={group.title} defaultOpen={open}>
                <ul>
                  {group.components.map((component) => (
                    <li key={component.id}>
                      <Link
                        variant="section"
                        current={component.href === page && 'location'}
                        {...target(component)}
                      >
                        {component.name}
                      </Link>
                      {searching && component.configurations.length > 0 && (
                        <ul>
                          {component.configurations.map((configuration) => (
                            <li key={configuration.id}>
                              <Link variant="section" className="pl-6" {...target(configuration)}>
                                {configuration.title}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </Disclosure>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
