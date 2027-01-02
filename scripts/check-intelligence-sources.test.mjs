/**
 * A registry entry can say its items always wait for the owner (#2232). The schema accepts only
 * `waitsForOwner: true`, so an entry that means to say so and is mistyped fails the check instead
 * of leaving the source trusted. These run the check on a copy of `intelligence/`.
 */
import { afterAll, describe, expect, it } from 'vitest'

import { copyIntelligence, removeCopies, runCheck } from './check-intelligence-harness.mjs'

const SOURCES = 'sources.yaml'
const FIELD = /^(\s+)waitsForOwner: true$/m

afterAll(removeCopies)

/** The check's exit code on a copy whose grants entry says `waitsForOwner: <value>`. */
const checkWith = (value) =>
  runCheck(
    copyIntelligence({ [SOURCES]: (text) => text.replace(FIELD, `$1waitsForOwner: ${value}`) }),
  ).status

describe('a source that waits for the owner', () => {
  it('passes with `true`', () => {
    expect(checkWith('true')).toBe(0)
  })

  it('fails with any other value', () => {
    for (const value of ['false', "'yes'", '1', 'null']) expect(checkWith(value)).toBe(1)
  })
})
