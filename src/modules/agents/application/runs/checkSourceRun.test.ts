import { describe, expect, it } from 'vitest'

import type { Caller } from '../../domain/caller'
import { inMemoryRunLog } from '../../testing/inMemoryRunLog'
import { checkSourceRun } from './checkSourceRun'

/*
 * The run a caller names as the one an item was reviewed from (#1698, #1930): the run log reads its
 * owner past access, and the rule (`judgeSourceRun`) decides from that owner and the caller's
 * scopes. On the in-memory run log; through real MCP requests, `cms/sourceRun.payload.test.ts`.
 */

const scout: Caller = { id: '10', scopes: ['suggest', 'publish'], credential: 'oauth' }
const reader: Caller = { ...scout, id: '11', scopes: ['read', 'publish', 'runs'] }

const runLog = inMemoryRunLog(
  [
    { id: '1', runId: 'scout-1', agent: '10' },
    { id: '2', runId: 'other-1', agent: '12' },
    { id: '3', runId: 'nobody-1', agent: null },
  ],
  '10',
)

describe('checkSourceRun', () => {
  it.each([null, undefined])('has nothing to check when the caller names %s', async (named) => {
    expect(await checkSourceRun(runLog, scout, named)).toBe('none')
    expect(await checkSourceRun(runLog, null, named)).toBe('none')
  })

  it('records the caller’s own run', async () => {
    expect(await checkSourceRun(runLog, scout, 'scout-1')).toBe('record')
  })

  it('records any stored run for a caller that reads every run', async () => {
    expect(await checkSourceRun(runLog, reader, 'other-1')).toBe('record')
    expect(await checkSourceRun(runLog, reader, 'nobody-1')).toBe('record')
  })

  it.each([
    ['another agent’s run', scout, 'other-1'],
    ['a run with no owner', scout, 'nobody-1'],
    ['a run that was never stored, whatever the scopes', reader, 'never-stored'],
    ['any run, to a request with no caller', null, 'scout-1'],
  ])('refuses %s', async (_, caller, named) => {
    expect(await checkSourceRun(runLog, caller, named)).toBe('refuse')
  })
})
