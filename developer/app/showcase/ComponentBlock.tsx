import { ExternalLink } from 'lucide-react'
import React from 'react'

import { Link } from '@/platform/ui'
import { cn } from '@/platform/ui/cn'
import { Text } from '@/platform/ui/Text'

import { REPOSITORY } from '../../../scripts/knowledge-map/vocabulary.mjs'

import { githubUrl } from '../map/links'
import type { ShowcaseComponent } from '../shell/showcaseIndex'
import type { Drawings } from './drawn'
import { ExampleCard } from './ExampleCard'
import { LANDING } from './landing'
import { Properties } from './Properties'
import { UsedBy } from './UsedBy.client'

/** Where a component is used on the site, and its code. */
export function Sources({ name, file, usedBy }: ShowcaseComponent) {
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-4">
      <UsedBy name={name} files={usedBy} />
      <Link
        href={githubUrl(REPOSITORY, file)}
        external
        variant="muted"
        icon={<ExternalLink aria-hidden="true" />}
        iconPosition="end"
      >
        Code<span className="sr-only"> of {name} on GitHub</span>
      </Link>
    </div>
  )
}

/**
 * Everything about one component (#1534): the examples of its configurations on the wide side, to try, and its
 * properties on the narrow one; one column where there is no room for two. On its own page the page's header names it.
 */
export function ComponentBlock({
  component,
  drawings,
  own,
}: {
  component: ShowcaseComponent
  /** Its examples as they start, by id */
  drawings: Drawings
  /** The page is this component's own, so its header has the name and the description */
  own: boolean
}) {
  const { id, name, description, examples, properties, inherits } = component
  const heading = own ? 'h2' : 'h3'
  return (
    <section
      id={id}
      tabIndex={-1}
      {...(own ? { 'aria-label': name } : { 'aria-labelledby': `name-of-${id}` })}
      // On its own page everything is this component's, so there is nothing to tell apart
      className={cn(
        '@container rounded-2xl ring-offset-8 ring-offset-background',
        LANDING,
        own && 'target:ring-0 target:ring-offset-0',
      )}
    >
      {!own && (
        <>
          <Text variant="section" id={`name-of-${id}`} className="break-words">
            {name}
          </Text>
          <Text variant="small" className="mt-1">
            {description}
          </Text>
        </>
      )}
      <Sources {...component} />
      <div className="mt-2 grid items-start gap-4 @2xl:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="grid min-w-0 gap-4">
          {examples.map((example) => (
            <ExampleCard
              key={example.id}
              example={example}
              drawing={drawings.get(example.id)}
              heading={heading}
            />
          ))}
        </div>
        {(properties.length > 0 || inherits) && (
          <Properties component={component} heading={heading} />
        )}
      </div>
    </section>
  )
}
