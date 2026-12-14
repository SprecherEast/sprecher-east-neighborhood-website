import { describe, expect, it } from 'vitest'

import { judgeSourceRun } from './sourceRun'

const check = (over: Partial<Parameters<typeof judgeSourceRun>[0]> = {}) =>
  judgeSourceRun({ named: 'scout-1', runOwner: '7', callerId: '9', scopes: ['read'], ...over })

describe('judgeSourceRun (#1698)', () => {
  it('has nothing to do when no run is named', () => {
    expect(check({ named: null, runOwner: undefined })).toBe('none')
  })

  it('records another agent’s run for a caller with the runs scope', () => {
    expect(check({ scopes: ['read', 'publish', 'runs'] })).toBe('record')
  })

  it('records the caller’s own run without the runs scope', () => {
    expect(check({ runOwner: '9', scopes: ['suggest'] })).toBe('record')
  })

  it('refuses another agent’s run to a caller without the runs scope', () => {
    expect(check({ scopes: ['read', 'suggest', 'publish'] })).toBe('refuse')
  })

  it('refuses a run that was never stored, whatever the scopes', () => {
    expect(check({ runOwner: undefined, scopes: ['runs'] })).toBe('refuse')
  })

  it('records a run with no owner only for a caller with the runs scope', () => {
    expect(check({ runOwner: null, scopes: ['runs'] })).toBe('record')
    expect(check({ runOwner: null, scopes: ['suggest', 'publish'] })).toBe('refuse')
  })

  it('refuses when the caller is unknown and the run is not readable to all', () => {
    expect(check({ callerId: null, runOwner: '9' })).toBe('refuse')
  })
})
