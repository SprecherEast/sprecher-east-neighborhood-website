'use client'

import { Search } from 'lucide-react'
import React, { useMemo, useRef, useState } from 'react'

import { Field, Link } from '@/platform/ui'
import { cn } from '@/platform/ui/cn'
import { Disclosure } from '@/platform/ui/Disclosure'

import { bestMatch, filterNav, type NavGroup } from './filterNav'

export type ShowcaseNavProps = {
  groups: NavGroup[]
  /** The showcase's address, when the navigation is shown on another page; its links are plain `#id` jumps without it */
  page?: string
  /** Called with the place a followed link leads to, for example to close the menu around it */
  onNavigate?: (id: string) => void
}

const resultText = (groups: NavGroup[]) => {
  const found = groups.reduce((sum, group) => sum + group.components.length, 0)
  return found === 0
    ? 'Nothing matches. Try a shorter word.'
    : `${found} component${found === 1 ? '' : 's'} found`
}

/**
 * The showcase's side navigation: its groups, their components and each one's configurations, with a search box that
 * filters them as the reader types. Enter jumps to the best match. It stands in the rail beside the showcase on a wide
 * screen and in the header's menu on a small one.
 */
export function ShowcaseNav({ groups, page = '', onNavigate }: ShowcaseNavProps) {
  const [query, setQuery] = useState('')
  const nav = useRef<HTMLElement>(null)
  const shown = useMemo(() => filterNav(groups, query), [groups, query])
  const searching = query.trim() !== ''

  const target = (id: string) => ({
    href: `${page}#${id}`,
    onClick: () => onNavigate?.(id),
  })
  const followBest = () => {
    const id = bestMatch(shown, query)
    if (id) nav.current?.querySelector<HTMLAnchorElement>(`a[href$="#${id}"]`)?.click()
  }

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
        {shown.map((group) => (
          // A new key opens every group a search leaves, and closes them again when it is cleared
          <li key={`${group.slug}|${searching}`}>
            <Disclosure variant="nav" summary={group.title} defaultOpen={searching}>
              <ul>
                {group.components.map((component) => (
                  <li key={component.id}>
                    <Link variant="section" {...target(component.id)}>
                      {component.name}
                    </Link>
                    {component.configurations.length > 0 && (
                      <ul>
                        {component.configurations.map((configuration) => (
                          <li key={configuration.id}>
                            <Link variant="section" className="pl-6" {...target(configuration.id)}>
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
        ))}
      </ul>
    </nav>
  )
}
