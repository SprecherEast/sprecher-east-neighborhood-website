import fs from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  PACKAGE_PURPOSES,
  PURPOSE_TAXONOMY,
  UNSORTED_PURPOSE,
  matchesSources,
  packagePurpose,
} from './model.mjs'

const dependencies = Object.keys(
  JSON.parse(fs.readFileSync('package.json', 'utf8')).dependencies ?? {},
)

describe('the purposes of the outside packages', () => {
  it('gives every runtime dependency exactly one purpose, so a new one must be sorted', () => {
    const unsorted = dependencies.filter((name) => packagePurpose(name).key === 'unsorted')
    expect(unsorted, 'add each to a purpose in scripts/architecture/purposes.mjs').toEqual([])
    const twice = dependencies.filter(
      (name) => PACKAGE_PURPOSES.filter((p) => matchesSources(p.packages, name)).length > 1,
    )
    expect(twice).toEqual([])
  })

  it('lists no package that is no longer a dependency, and no purpose with none', () => {
    const stale = PACKAGE_PURPOSES.flatMap((purpose) =>
      purpose.packages.filter((glob) => !dependencies.some((d) => matchesSources([glob], d))),
    )
    expect(stale).toEqual([])
  })

  it('names each purpose by a tag of the taxonomy, with a key that is the tag code', () => {
    expect(PURPOSE_TAXONOMY.url).toBe('https://bestofjs.org/tags')
    const keys = PACKAGE_PURPOSES.map((p) => p.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const purpose of PACKAGE_PURPOSES) {
      expect(purpose.key).toMatch(/^[a-z][a-z-]*$/)
      expect(purpose.name).not.toBe('')
      expect(purpose.packages.length).toBeGreaterThan(0)
    }
    expect(keys).not.toContain(UNSORTED_PURPOSE.key)
  })

  it('reads the purpose of an import by its package name, and is unsorted for an unknown one', () => {
    expect(packagePurpose('next/cache').key).toBe('fullstack')
    expect(packagePurpose('@radix-ui/react-dialog').key).toBe('headless')
    expect(packagePurpose('@payloadcms/db-sqlite').key).toBe('sql')
    expect(packagePurpose('@payloadcms/ui/rsc').key).toBe('cms')
    expect(packagePurpose('cross-env').key).toBe('config')
    expect(packagePurpose('left-pad')).toBe(UNSORTED_PURPOSE)
  })
})
