'use client'

import React, { useEffect, useState } from 'react'

import { defaultSettings, type Example } from '@/platform/ui/example'

import type { ExampleSource } from '../shell/showcaseIndex'
import { exampleStem } from './exampleStem'
import { Waiting } from './WhenNear.client'

/**
 * A client example as it starts (docs/ui/showcase-examples.md): drawn here, because a server page cannot call what a
 * client module exports. Its code is loaded when it is first drawn; a load that fails is thrown to the boundary around it.
 */
export function ClientExample({ file, name }: Pick<ExampleSource, 'file' | 'name'>) {
  const [example, setExample] = useState<Example | null>(null)
  const [problem, setProblem] = useState<unknown>(null)

  useEffect(() => {
    import(/* @vite-ignore */ `../../../src/platform/${exampleStem(file)}.examples.client.tsx`)
      .then((examples: Record<string, Example>) => {
        if (!examples[name]) throw new Error(`${file} has no example ${name}`)
        setExample(examples[name])
      })
      .catch(setProblem)
  }, [file, name])

  if (problem) throw problem
  return example ? <>{example.render(defaultSettings(example.settings))}</> : <Waiting />
}
