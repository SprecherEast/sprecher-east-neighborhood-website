import React from 'react'

import { cn } from '@/platform/ui/cn'
import { Text } from '@/platform/ui/Text'

import type { ShowcaseComponent } from '../shell/showcaseIndex'
import { Sources } from './ComponentBlock'
import { LANDING } from './landing'

/** The components of a page that have no example yet: what each is, where it is used, and its code. */
export function WaitingList({ components }: { components: ShowcaseComponent[] }) {
  return (
    <section aria-labelledby="no-example-yet">
      <Text variant="section" id="no-example-yet">
        No example yet
      </Text>
      <ul role="list" className="mt-2 divide-y divide-border">
        {components.map((component) => (
          <li key={component.id} className="py-1">
            {/* Its own box, so the outline of the one a link lands on clears the text and the lines stay aligned */}
            <div
              id={component.id}
              tabIndex={-1}
              className={cn('-mx-3 rounded-lg px-3 pt-3', LANDING)}
            >
              <Text variant="subsection" as="h3" className="break-words">
                {component.name}
              </Text>
              <Text variant="small">{component.description}</Text>
              <Sources {...component} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
