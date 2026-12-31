import React from 'react'

import { Badge, BadgeList } from '@/platform/ui/Badge'
import { Card } from '@/platform/ui/Card'
import { Text } from '@/platform/ui/Text'

import type { ShowcaseComponent } from '../shell/showcaseIndex'

/** What can be set on a component: each property's name, the options it takes, and what it controls. */
export function Properties({
  component: { properties, inherits },
  heading,
}: {
  component: ShowcaseComponent
  /** The heading's level, one under the component's */
  heading: 'h2' | 'h3'
}) {
  return (
    // No landmark of its own: a shared page has one of these per component, all called the same
    <Card variant="muted" padding="sm">
      <Text variant="subsection" as={heading}>
        Properties
      </Text>
      <dl className="divide-y divide-border">
        {properties.map(({ name, required, options, kind, description }) => (
          <div key={name} className="space-y-2 py-3">
            <dt className="flex flex-wrap items-baseline justify-between gap-x-2">
              <span className="font-mono text-sm font-semibold break-all text-foreground">
                {name}
              </span>
              <Text variant="small" as="span">
                {options.length > 0 ? '' : kind}
                {required && (options.length > 0 ? 'required' : ', required')}
              </Text>
            </dt>
            {options.length > 0 && (
              <dd>
                <BadgeList>
                  {options.map((option) => (
                    <Badge key={option} variant="outline" size="xs">
                      {option}
                    </Badge>
                  ))}
                </BadgeList>
              </dd>
            )}
            {description && (
              <dd>
                <Text variant="small">{description}</Text>
              </dd>
            )}
          </div>
        ))}
      </dl>
      {inherits && (
        <Text variant="small" className="border-t border-border pt-3">
          Also takes everything the element it draws takes.
        </Text>
      )}
    </Card>
  )
}
