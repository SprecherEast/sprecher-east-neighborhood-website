import type { Field } from 'payload'
import { describe, expect, it } from 'vitest'

import { EVENT_RICH_TEXT_BLOCKS, RICH_TEXT_BLOCKS } from '@/platform/richtext/blockConfigs'

import { BLOCK_WORDS } from '../../domain/replaceText'

/*
 * `replaceText` (#2208) counts words over every block field a reader sees, by name
 * (`BLOCK_WORDS`). Read from the block configs themselves, so a new text field has to be put on one
 * side: words it counts and may change, or a string it never touches.
 */

/** Text fields that are not words: an address, a link's own words, and what matches chart data. */
const NOT_WORDS = ['linkUrl', 'linkLabel', 'key']

/** The names of the fields of these types, wherever they sit in a block. */
function namesOf(fields: Field[], types: readonly string[]): string[] {
  return fields.flatMap((field) => [
    ...('name' in field && types.includes(field.type) ? [field.name] : []),
    ...('fields' in field ? namesOf(field.fields, types) : []),
    ...('blocks' in field ? field.blocks.flatMap((block) => namesOf(block.fields, types)) : []),
  ])
}

const blocks = [...RICH_TEXT_BLOCKS, ...EVENT_RICH_TEXT_BLOCKS]
const named = (...types: string[]) =>
  [...new Set(blocks.flatMap((block) => namesOf(block.fields, types)))].sort()

describe('the block fields that hold words', () => {
  it('are every text field of the blocks an editor can use, but the ones that hold no words', () => {
    expect([...BLOCK_WORDS, ...NOT_WORDS].sort()).toEqual(named('text', 'textarea'))
  })

  it('share no name with a setting or a code sample', () => {
    const settings = named('select', 'radio', 'code', 'upload', 'relationship')
    expect(settings.filter((name) => BLOCK_WORDS.has(name))).toEqual([])
  })
})
