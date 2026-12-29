import type { ReactNode } from 'react'

import { defineExample } from './example'
import { GlassPanel } from './GlassPanel'
import { Text } from './Text'

/** A drawing of hills and a sun for the glass to lie over, in the theme's colors */
function Scene({ children }: { children: ReactNode }) {
  return (
    <div className="relative mx-auto w-full max-w-sm overflow-hidden rounded-xl bg-primary/40 p-4">
      <svg
        aria-hidden="true"
        viewBox="0 0 300 100"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full"
      >
        <circle cx="235" cy="34" r="12" className="fill-on-image" />
        <path d="M0 75 Q75 25 150 70 T300 55 V100 H0 Z" className="fill-primary" />
        <path d="M0 90 Q90 60 180 88 T300 80 V100 H0 Z" className="fill-foreground/60" />
      </svg>
      <div className="relative">{children}</div>
    </div>
  )
}

export const OverADrawing = defineExample({
  purpose: 'Frosted glass over a picture, with its own shade so the words stay readable',
  render: () => (
    <Scene>
      <GlassPanel>
        <Text variant="small" className="text-on-image">
          Saturday walk: meet at the park shelter.
        </Text>
      </GlassPanel>
    </Scene>
  ),
})

export const Narrow = defineExample({
  purpose: 'Its size and place can change; the glass stays the same',
  render: () => (
    <Scene>
      <GlassPanel className="ml-auto max-w-44">
        <Text variant="small" className="text-on-image">
          Bring a water bottle.
        </Text>
      </GlassPanel>
    </Scene>
  ),
})
