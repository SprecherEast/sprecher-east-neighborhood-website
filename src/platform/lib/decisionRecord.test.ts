import { describe, expect, it } from 'vitest'

import { appendDecision, lastDecision } from './decisionRecord'

describe('appendDecision', () => {
  it('starts a record with the first decision', () => {
    expect(appendDecision(null, 'Held.')).toBe('Held.')
    expect(appendDecision(undefined, 'Held.')).toBe('Held.')
    expect(appendDecision('  \n', 'Held.')).toBe('Held.')
  })

  it('adds each decision on its own line, after any trailing space', () => {
    expect(appendDecision('Held.\n', 'Published.')).toBe('Held.\nPublished.')
    expect(appendDecision(appendDecision('A', 'B'), 'C')).toBe('A\nB\nC')
  })
})

describe('lastDecision', () => {
  it('is the newest line', () => {
    expect(lastDecision('Held.\nPublished.\n')).toBe('Published.')
    expect(lastDecision('Held.')).toBe('Held.')
  })

  it('is empty when there is no record', () => {
    expect(lastDecision(null)).toBe('')
    expect(lastDecision(undefined)).toBe('')
    expect(lastDecision('')).toBe('')
  })

  it('reads back what appendDecision wrote', () => {
    expect(lastDecision(appendDecision('Held.', 'Taken back.'))).toBe('Taken back.')
  })
})
