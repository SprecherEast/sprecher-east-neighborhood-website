'use client'

import React, { Suspense, use, useState } from 'react'

import {
  defaultSettings,
  type Example,
  type SettingValues,
  type ExampleSettings,
} from '@/platform/ui/example'

import type { ExampleSource } from '../shell/showcaseIndex'
import { exampleStem } from './exampleStem'

export type ExampleValues = Record<string, string | boolean>

/** The module of an examples file. Each `import()` says which files it may be, so the bundler follows no others. */
const load = ({ file, kind }: Pick<ExampleSource, 'file' | 'kind'>) =>
  (kind === 'client'
    ? import(/* @vite-ignore */ `../../../src/platform/${exampleStem(file)}.examples.client.tsx`)
    : import(
        /* @vite-ignore */ `../../../src/platform/${exampleStem(file)}.examples.tsx`
      )) as Promise<Record<string, Example>>

async function exampleAt({ file, name, kind }: ExampleSource): Promise<Example> {
  const examples = await load({ file, kind })
  if (!examples[name]) throw new Error(`${file} has no example ${name}`)
  return examples[name]
}

function Draw({ asked, values }: { asked: Promise<Example>; values?: ExampleValues }) {
  const example = use(asked)
  // The settings' controls give each value the type its kind asks for
  return example.render(
    (values as SettingValues<ExampleSettings> | undefined) ?? defaultSettings(example.settings),
  )
}

/** The client examples of the page: with nothing to hold their place, `use` needs the same promise at every try. */
const ofPage = new Map<string, Promise<Example>>()

/**
 * A client example as a page starts with it (docs/ui/showcase-examples.md): drawn by a client component, because a
 * server page cannot call what a client module exports. The page waits for it, so it is in the built page in its place
 * and nothing grows while a link scrolls. A load that fails is thrown to the boundary around it.
 */
export function ClientExample(source: ExampleSource) {
  const key = `${source.file}#${source.name}`
  const asked = ofPage.get(key) ?? exampleAt(source)
  ofPage.set(key, asked)
  return <Draw asked={asked} />
}

/**
 * An example whose settings a visitor changed. Its code is loaded at the first change, with the example as it started
 * in its place until then; one that failed is asked for again after "Start over".
 */
export function ChangedExample({
  values,
  start,
  ...source
}: ExampleSource & { values: ExampleValues; start: React.ReactNode }) {
  // Asked for once, above the boundary: what is under it is thrown away while it waits
  const [asked] = useState(() => exampleAt(source))
  return (
    <Suspense fallback={start}>
      <Draw asked={asked} values={values} />
    </Suspense>
  )
}
