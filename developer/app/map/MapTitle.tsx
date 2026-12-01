import React from 'react'

import { Text } from '@/platform/ui/Text'

const NAME = 'Sprecher East'
const SUBTITLE = 'Knowledge Map'

/**
 * The map's title: the site's name, with "Knowledge Map" under it in the kit's small capitals, its letters spread
 * evenly so the line is exactly as wide as the name (the block takes the name's width, the line fills it). A screen
 * reader hears the two lines as plain words.
 */
export function MapTitle() {
  return (
    <span className="inline-flex flex-col leading-tight">
      <span className="text-base font-bold text-foreground">{NAME}</span>{' '}
      <Text as="span" variant="overline" className="flex justify-between tracking-normal">
        <span className="sr-only">{SUBTITLE}</span>
        {[...SUBTITLE].map((letter, i) => (
          <span key={i} aria-hidden="true">
            {letter === ' ' ? ' ' : letter}
          </span>
        ))}
      </Text>
    </span>
  )
}
