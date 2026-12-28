import React from 'react'

import { Text } from '@/platform/ui/Text'
import { defaultSettings, type Example } from '@/platform/ui/example'

import type { ExampleSource } from '../shell/showcaseIndex'
import { ClientExample } from './ClientExample.client'
import { exampleStem } from './exampleStem'
import { WhenNear } from './WhenNear.client'

const PROBLEM = <Text variant="small">This preview did not load.</Text>

/** The example itself, as it starts: a server one is drawn here, a client one by a client component. */
async function drawn({ file, name, kind }: ExampleSource): Promise<React.ReactNode> {
  if (kind === 'client') return <ClientExample file={file} name={name} />
  try {
    const examples = (await import(
      /* @vite-ignore */ `../../../src/platform/${exampleStem(file)}.examples.tsx`
    )) as Record<string, Example>
    const example = examples[name]
    return example.render(defaultSettings(example.settings))
  } catch (error) {
    console.error(`The preview ${name} of ${file} did not load:`, error)
    return PROBLEM
  }
}

/**
 * The small preview at the top of a component's panel: the real component, to look at. It is `inert`, so nothing in it
 * takes focus, is pressed or is read out (the panel's words say what it is), and `contain-content` keeps what it
 * draws, a fixed bar too, inside its box. One that throws leaves a line in its place.
 */
export async function previewOf(example: ExampleSource): Promise<React.ReactNode> {
  return (
    <div
      inert
      data-preview
      className="flex h-36 items-center-safe border-b border-border bg-background p-4 contain-content sm:h-40"
    >
      {/* A button, a badge or a row of them sits in the middle, wrapped or not; a block fills the width */}
      <div className="w-full min-w-0 text-center *:justify-center *:text-left">
        <WhenNear fallback={PROBLEM}>{await drawn(example)}</WhenNear>
      </div>
    </div>
  )
}
