import React from 'react'

import { Text } from '@/platform/ui/Text'
import { defaultSettings, type Example } from '@/platform/ui/example'

import type { ExampleSource } from '../shell/showcaseIndex'
import { ClientExample } from './ClientExample.client'
import { exampleStem } from './exampleStem'

/** What stands in the place of an example that did not load or threw. */
export const PROBLEM = <Text variant="small">This example did not load.</Text>

/** What was drawn for each thing, by its key. */
export type Drawings = Map<string, React.ReactNode>

/** Draws every one before the page is put together, so the parts that show them need not wait. */
export const drawAll = async (all: [string, Promise<React.ReactNode>][]): Promise<Drawings> =>
  new Map(await Promise.all(all.map(async ([key, node]) => [key, await node] as const)))

/** An example as it starts: a server one is drawn here, a client one by a client component that is handed it. */
export async function drawn({ file, name, kind }: ExampleSource): Promise<React.ReactNode> {
  try {
    const stem = exampleStem(file)
    const examples = (await (kind === 'client'
      ? import(/* @vite-ignore */ `../../../src/platform/${stem}.examples.client.tsx`)
      : import(/* @vite-ignore */ `../../../src/platform/${stem}.examples.tsx`))) as Record<
      string,
      Example
    >
    const example = examples[name]
    return kind === 'client' ? (
      <ClientExample example={example} />
    ) : (
      example.render(defaultSettings(example.settings))
    )
  } catch (error) {
    console.error(`The example ${name} of ${file} did not load:`, error)
    return PROBLEM
  }
}
