import React, { Suspense } from 'react'

import type { ExampleSource } from '../shell/showcaseIndex'
import { drawn, PROBLEM } from './drawn'
import { FitPreview } from './FitPreview.client'
import { Waiting, WhenNear } from './WhenNear.client'

/**
 * The small preview at the top of a panel: the real component, to look at. It is `inert`, so nothing in it takes
 * focus, is pressed or is read out (the panel's words say what it is), and `contain-content` keeps what it draws, a
 * fixed bar too, inside its box. One that throws leaves a line in its place.
 */
export async function previewOf(example: ExampleSource): Promise<React.ReactNode> {
  return (
    <div
      inert
      data-preview
      className="flex h-36 items-center border-b border-border bg-background p-4 contain-content sm:h-40"
    >
      <FitPreview>
        <WhenNear fallback={PROBLEM}>
          {/* A client example's code is loaded now, not with the page */}
          <Suspense fallback={<Waiting />}>{await drawn(example)}</Suspense>
        </WhenNear>
      </FitPreview>
    </div>
  )
}
