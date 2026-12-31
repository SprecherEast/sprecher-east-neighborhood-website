'use client'

import React, { useEffect, useState } from 'react'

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

/**
 * An example of a client examples file, drawn by a client component because a server page cannot call what a client
 * module exports. The page hands it over by reference, so its code comes with the page's own scripts: it is in the built
 * page in its place, and nothing grows while a link scrolls.
 */
export function ClientExample({ example, values }: { example: Example; values?: ExampleValues }) {
  // The settings' controls give each value the type its kind asks for
  return example.render(
    (values as SettingValues<ExampleSettings> | undefined) ?? defaultSettings(example.settings),
  )
}

type LoadedExampleProps = ExampleSource & {
  values?: ExampleValues
  /** What stands in its place until its code is there */
  start: React.ReactNode
}

/**
 * An example whose code is loaded when it is first drawn: a client one in a preview, or one whose settings a visitor
 * changed. A load that fails is thrown to the boundary around it, and asked for again when it is drawn anew.
 */
export function LoadedExample({ values, start, file, name, kind }: LoadedExampleProps) {
  const [loaded, setLoaded] = useState<{ example?: Example; error?: unknown }>({})

  useEffect(() => {
    let gone = false
    const keep = (result: typeof loaded) => {
      if (!gone) setLoaded(result)
    }
    exampleAt({ file, name, kind }).then(
      (example) => keep({ example }),
      (error: unknown) => keep({ error }),
    )
    return () => {
      gone = true
    }
  }, [file, name, kind])

  if (loaded.error) throw loaded.error
  return loaded.example ? <ClientExample example={loaded.example} values={values} /> : start
}
