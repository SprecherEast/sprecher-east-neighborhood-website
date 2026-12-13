import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * The `server-only` guard stays where database and CMS code lives (the owner's decision of
 * 2026-12-06, #1766): every module's server.ts, and every data/ file that imports anything. A data/
 * file with no imports (a plain type and its helper) holds no database code. Use cases may drop the
 * guard: lint keeps client code from importing them (lint-client.test.mjs).
 *
 * One exception, the other way round (the owner's decision of 2026-12-12, #1809, #1881): cms.ts is
 * Payload's composition root and binds the hooks to the area's adapter, and the Payload command
 * line loads it outside Next.js, where the guard throws. So the data/ files an area's cms.ts loads
 * (its data/adapter.ts and every data/ file that one imports, followed through relative imports)
 * must not carry the guard.
 */
const GUARD = /^import 'server-only'$/m
const IMPORTS = /^\s*import\b/m
const RELATIVE = /^\s*(?:import|export)\b[^'"]*?from\s+'(\.{1,2}\/[^']+)'/gm

const files = execFileSync('git', ['ls-files', '-z', '--', 'src/modules'], { encoding: 'utf8' })
  .split('\0')
  .filter((file) => /\.tsx?$/.test(file) && !/\.(test|spec|stories)\.tsx?$|\/testing\//.test(file))
const text = (file) => fs.readFileSync(file, 'utf8')
const known = new Set(files)

/** The source files `file` imports by relative path. */
function relativeImports(file) {
  return [...text(file).matchAll(RELATIVE)].flatMap(([, specifier]) => {
    const base = path.posix.join(path.posix.dirname(file), specifier)
    const found = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((f) => known.has(f))
    return found ? [found] : []
  })
}

/** The data/ files an area's cms.ts loads, through any chain of relative imports inside data/. */
function dataLoadedBy(entry) {
  const dataFolder = `${path.posix.dirname(entry)}/data/`
  const seen = new Set()
  const queue = relativeImports(entry).filter((file) => file.startsWith(dataFolder))
  while (queue.length > 0) {
    const file = queue.shift()
    if (seen.has(file)) continue
    seen.add(file)
    queue.push(...relativeImports(file).filter((next) => next.startsWith(dataFolder)))
  }
  return seen
}

describe('the server-only guard', () => {
  const entries = files.filter((file) => /^src\/modules\/[^/]+\/server\.ts$/.test(file))
  const cmsRoots = files.filter((file) => /^src\/modules\/[^/]+\/cms\.ts$/.test(file))
  const data = files.filter((file) => /^src\/modules\/[^/]+\/data\//.test(file))
  const loadedByCms = new Set(cmsRoots.flatMap((entry) => [...dataLoadedBy(entry)]))

  it('finds the files it checks', () => {
    expect(entries.length).toBeGreaterThan(0)
    expect(data.length).toBeGreaterThan(0)
    // Contact forms' cms.ts binds its adapter (#1881), so the exception is exercised
    expect(loadedByCms).toContain('src/modules/contact/data/adapter.ts')
  })

  it('starts every server.ts', () => {
    expect(entries.filter((file) => !GUARD.test(text(file)))).toEqual([])
  })

  it('starts every data/ file that imports anything, but those cms.ts loads', () => {
    const unguarded = data.filter(
      (file) => !loadedByCms.has(file) && IMPORTS.test(text(file)) && !GUARD.test(text(file)),
    )
    expect(unguarded).toEqual([])
  })

  it('starts no data/ file that cms.ts loads, which the Payload command line runs', () => {
    expect([...loadedByCms].filter((file) => GUARD.test(text(file)))).toEqual([])
  })

  it('starts no cms.ts', () => {
    expect(cmsRoots.filter((file) => GUARD.test(text(file)))).toEqual([])
  })
})
