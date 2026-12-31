import { Link2 } from 'lucide-react'
import React from 'react'

import { Link } from '@/platform/ui'
import { Card } from '@/platform/ui/Card'
import { cn } from '@/platform/ui/cn'
import { Text } from '@/platform/ui/Text'

import type { ShowcaseExample } from '../shell/showcaseIndex'
import { PROBLEM } from './drawn'
import { LANDING } from './landing'
import { LiveExample } from './LiveExample.client'

/** One configuration of a component: its name, what it is for, a link that leads back to it, and the example to try. */
export function ExampleCard({
  example,
  drawing,
  heading,
}: {
  example: ShowcaseExample
  /** The example as it starts */
  drawing: React.ReactNode
  /** The heading's level, one under its component's */
  heading: 'h2' | 'h3'
}) {
  const { id, title, purpose, file, name, kind, settings, source } = example
  return (
    <Card
      as="article"
      variant="outline"
      padding="none"
      id={id}
      tabIndex={-1}
      aria-labelledby={`name-of-${id}`}
      // Not clipped, so a menu in the example can open past the card's edge
      className={cn('overflow-visible', LANDING)}
    >
      <div className="flex items-start justify-between gap-2 py-3 pr-1 pl-4">
        <div className="min-w-0">
          <Text variant="subsection" as={heading} id={`name-of-${id}`}>
            {title}
          </Text>
          <Text variant="small">{purpose}</Text>
        </div>
        <Link href={`#${id}`} variant="muted" iconOnly icon={<Link2 aria-hidden="true" />}>
          Link to {title}
        </Link>
      </div>
      <LiveExample {...{ file, name, kind, settings, source }} problem={PROBLEM}>
        {drawing}
      </LiveExample>
    </Card>
  )
}
