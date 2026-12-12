import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * The `server-only` guard stays where database and CMS code lives (the owner's decision of
 * 2026-12-06, #1766): every module's server.ts, and every data/ file that imports anything. A data/
 * file with no imports (a plain type and its helper) holds no database code. Use cases may drop the
 * guard: lint keeps client code from importing them (lint-client.test.mjs).
 */
const GUARD = /^import 'server-only'$/m
const IMPORTS = /^\s*import\b/m

const files = execFileSync('git', ['ls-files', '-z', '--', 'src/modules'], { encoding: 'utf8' })
  .split('\0')
  .filter((file) => /\.tsx?$/.test(file) && !/\.(test|spec|stories)\.tsx?$|\/testing\//.test(file))
const text = (file) => fs.readFileSync(file, 'utf8')

describe('the server-only guard', () => {
  const entries = files.filter((file) => /^src\/modules\/[^/]+\/server\.ts$/.test(file))
  const data = files.filter((file) => /^src\/modules\/[^/]+\/data\//.test(file))

  it('finds the files it checks', () => {
    expect(entries.length).toBeGreaterThan(0)
    expect(data.length).toBeGreaterThan(0)
  })

  it('starts every server.ts', () => {
    expect(entries.filter((file) => !GUARD.test(text(file)))).toEqual([])
  })

  it('starts every data/ file that imports anything', () => {
    const unguarded = data.filter((file) => IMPORTS.test(text(file)) && !GUARD.test(text(file)))
    expect(unguarded).toEqual([])
  })
})
