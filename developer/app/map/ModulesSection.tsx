import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'
import { Text } from '@/platform/ui/Text'

import type { LeftPanelProps } from './LeftPanel.client'
import { COARSE_TARGET, HEADING } from './touch'

/** A chip for each domain: a click switches it off or on, Shift-click shows it alone (again: every domain). */
export function ModulesSection({ m }: LeftPanelProps) {
  const { tree, hidden, areaColours, drill } = m
  return (
    <section aria-labelledby="map-modules">
      <Text variant="label" as="h3" className={HEADING} id="map-modules">
        Domains{' '}
        <span className="font-normal tracking-normal normal-case">
          · Shift-click to show one alone
        </span>
      </Text>
      <ul className="mt-2 flex flex-wrap gap-2">
        {tree.domains.map((domain) => {
          const on = domain.clusters.some((k) => !hidden.has(k))
          return (
            <li key={domain.key}>
              <Button
                variant={on ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={on}
                className={cn(
                  'rounded-full',
                  COARSE_TARGET,
                  !on && 'text-muted-foreground line-through',
                )}
                iconStart={
                  <span
                    aria-hidden="true"
                    style={{ background: areaColours[domain.tone] ?? 'var(--muted-foreground)' }}
                    className={cn(
                      'inline-block size-2 shrink-0 rounded-full',
                      !on && 'opacity-[0.38]',
                    )}
                  />
                }
                onClick={(e) =>
                  e.shiftKey ? drill.soloModule(domain.key) : drill.toggleModule(domain.key)
                }
              >
                {domain.label}
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
