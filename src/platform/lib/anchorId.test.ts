import { describe, expect, it } from 'vitest'

import { anchorId } from './anchorId'

describe('anchorId', () => {
  it('writes words as a readable address part, folding accents to their letters', () => {
    expect(anchorId('Café & the "Big" Plan')).toBe('cafe-the-big-plan')
  })

  it('keeps letters, digits, underscores and hyphens, and joins words with one hyphen', () => {
    expect(anchorId('  Route 51: Phase_2 — Next steps  ')).toBe('route-51-phase_2-next-steps')
    expect(anchorId('Ready -- or not')).toBe('ready-or-not')
    expect(anchorId('-Leading and trailing-')).toBe('leading-and-trailing')
  })

  it('never comes back empty', () => {
    expect(anchorId('???')).toBe('section')
  })
})
