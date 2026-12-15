import { describe, expect, it } from 'vitest'

import { codeLines } from './codeLines'

describe('codeLines (#2038)', () => {
  it('splits at every kind of line break, as the highlighter does', () => {
    expect(codeLines('a\r\nb\rc\nd')).toEqual(['a', 'b', 'c', 'd'])
  })

  it('keeps an empty line, and a closing line break, as a line of its own height', () => {
    expect(codeLines('a\n\nb\n')).toEqual(['a', '\n', 'b', '\n'])
  })
})
