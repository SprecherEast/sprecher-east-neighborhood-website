import React from 'react'

import type { Example } from '@/platform/ui/example'

import type { ExampleSource } from '../shell/showcaseIndex'
import { ClientExample } from './ClientExample.client'
import { drawn, PROBLEM } from './drawn'
import { exampleStem } from './exampleStem'

/**
 * An example on a component's page: a client one is handed to a client component, so its code is one of the page's own
 * scripts. Only that page imports this file: the bundler gives every page that does all the client examples, and the
 * landing page loads each when its preview comes near the screen.
 */
export async function pageExample(source: ExampleSource): Promise<React.ReactNode> {
  if (source.kind === 'server') return drawn(source)
  const { file, name } = source
  try {
    const examples = (await import(
      /* @vite-ignore */ `../../../src/platform/${exampleStem(file)}.examples.client.tsx`
    )) as Record<string, Example>
    return <ClientExample example={examples[name]} />
  } catch (error) {
    console.error(`The example ${name} of ${file} did not load:`, error)
    return PROBLEM
  }
}
