import React from 'react'

import type { ExampleSource } from '../shell/showcaseIndex'
import { LoadedExample } from './ClientExample.client'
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
          {/* A client example's code is loaded then, not with the page */}
          {example.kind === 'client' ? (
            <LoadedExample
              file={example.file}
              name={example.name}
              kind={example.kind}
              start={<Waiting />}
            />
          ) : (
            await drawn(example)
          )}
        </WhenNear>
      </FitPreview>
    </div>
  )
}
