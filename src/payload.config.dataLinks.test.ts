import type { Field, SanitizedConfig } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import { DATA_LINKS } from '@/platform/lib/categorized'
import { loadConfig } from '@/platform/payload/testing/accessHarness'

/**
 * The data links the shared content base declares (decision 0026 rule D2, #1778) are real: each
 * names a top-level relation field of that content type pointing at the declared type, so a
 * renamed or removed field can't leave a declaration that allows nothing, or the wrong field.
 */

let config: SanitizedConfig

beforeAll(async () => {
  config = await loadConfig()
}, 60_000)

/** The relation targets of the field `name` among `fields`, or null when there is no such field. */
function targetsOf(fields: Field[], name: string): string[] | null {
  const field = fields.find((candidate) => 'name' in candidate && candidate.name === name)
  if (!field || (field.type !== 'relationship' && field.type !== 'upload')) return null
  return [field.relationTo].flat()
}

describe('the content base’s declared data links', () => {
  it.each(DATA_LINKS.map((link) => [`${link.from}.${link.field}`, link] as const))(
    '%s points at the declared type',
    (_name, { from, field, to }) => {
      // a link may start at a collection or a global: compare the slugs as plain text
      const named = ({ slug }: { slug: string }) => slug === from
      const type = config.collections.find(named) ?? config.globals.find(named)

      expect(type, `no content type ${from}`).toBeDefined()
      expect(targetsOf(type?.fields ?? [], field)).toEqual([to])
    },
  )
})
