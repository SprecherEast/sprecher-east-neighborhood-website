/** A note opens with what it holds and a link to the note or file to read next (#1590). */
import { describe, expect, it } from 'vitest'

import { parseNote } from './note.mjs'
import { checkNote } from './rules.mjs'
import { GOOD_FIELDS, GOOD_FILES, NOTE_PATH, frontmatter, messagesOf, strict } from './testkit.mjs'

const SECTION = '\n## Behaviors and events\n\n- A thing (`domain/rule.ts`).\n'
const note = (purpose) => frontmatter(GOOD_FIELDS) + `\n# Demo\n\n${purpose}\n${SECTION}`
const run = (text) =>
  messagesOf(checkNote({ schema: strict, path: NOTE_PATH, text, files: GOOD_FILES }), 'NOTE-TITLE')

describe('the opening of a note', () => {
  it('passes when the purpose paragraph links to a file that exists', () => {
    expect(
      run(note('What it holds. Read next: [the index](../../../docs/knowledge/index.md).')),
    ).toEqual([])
  })

  it('fails when the purpose paragraph links nowhere, even if it names a path', () => {
    expect(run(note('What it holds, see `domain/rule.ts`.'))).toEqual([
      'the purpose paragraph must link to the note or file to read next',
    ])
  })

  it('does not count a link that sits under a section or in a comment', () => {
    const text = note('What it holds. <!-- [x](../../../docs/knowledge/index.md) -->')
    expect(run(text)).toHaveLength(1)
    expect(run(text.replace('- A thing', '- [i](../../../docs/knowledge/index.md)'))).toHaveLength(
      1,
    )
  })

  it('does not count a web link', () => {
    expect(run(note('What it holds, [site](https://example.com/a.md).'))).toHaveLength(1)
  })

  it('reads the purpose from the body, link included', () => {
    const parsed = parseNote(note('Holds [x](a.md).'))
    expect(parsed.purpose).toBe('Holds [x](a.md).')
  })
})
