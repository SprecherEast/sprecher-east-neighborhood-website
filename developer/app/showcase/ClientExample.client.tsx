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
import { Waiting } from './WhenNear.client'

export type ExampleValues = Record<string, string | boolean>

/** The module of an examples file. Each `import()` says which files it may be, so the bundler follows no others. */
const load = ({ file, kind }: Pick<ExampleSource, 'file' | 'kind'>) =>
  (kind === 'client'
    ? import(/* @vite-ignore */ `../../../src/platform/${exampleStem(file)}.examples.client.tsx`)
    : import(
        /* @vite-ignore */ `../../../src/platform/${exampleStem(file)}.examples.tsx`
      )) as Promise<Record<string, Example>>

/**
 * An example drawn in the browser (docs/ui/showcase-examples.md): a client one, because a server page cannot call what
 * a client module exports, and any whose settings a visitor changed. Its code is loaded when it is first drawn, with
 * `fallback` in its place until then; a load that fails is thrown to the boundary around it.
 */
export function ClientExample({
  file,
  name,
  kind,
  values,
  fallback = <Waiting />,
}: ExampleSource & { values?: ExampleValues; fallback?: React.ReactNode }) {
  const [example, setExample] = useState<Example | null>(null)
  const [problem, setProblem] = useState<unknown>(null)

  useEffect(() => {
    load({ file, kind })
      .then((examples) => {
        if (!examples[name]) throw new Error(`${file} has no example ${name}`)
        setExample(examples[name])
      })
      .catch(setProblem)
  }, [file, name, kind])

  if (problem) throw problem
  if (!example) return fallback
  // The settings' controls give each value the type its kind asks for
  return example.render(
    (values as SettingValues<ExampleSettings> | undefined) ?? defaultSettings(example.settings),
  )
}
