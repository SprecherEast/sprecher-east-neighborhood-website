import { describe, expect, it } from 'vitest'

import type { Caller } from '../../domain/caller'
import { inMemoryRunLog } from '../../testing/inMemoryRunLog'
import { REPORT } from '../../testing/runLogContract'
import { mayReportOn } from './mayReportOn'
import { reportItem } from './reportItem'
import { requireOwnRun } from './requireOwnRun'

/*
 * An agent attaches what it sends only to a run it owns (#1698, #1930): finding its run, adding a
 * report on it, and the check the review-item hook makes. Holding the `runs` scope, which reads
 * every agent's runs, never widens any of them. On the in-memory run log; the same calls through
 * real MCP requests are `src/payload.config.agentTools.test.ts` and `cms/runReports.payload.test.ts`.
 */

const scout: Caller = { id: '10', scopes: ['suggest'], credential: 'key' }
const reader: Caller = { id: '11', scopes: ['read', 'suggest', 'runs'], credential: 'oauth' }

const runLog = () =>
  inMemoryRunLog(
    [
      { id: '1', runId: 'scout-1', agent: '10' },
      { id: '2', runId: 'reader-1', agent: '11' },
      { id: '3', runId: 'nobody-1', agent: null },
    ],
    '10',
  )

describe('requireOwnRun', () => {
  it('finds the caller’s own run', async () => {
    expect(await requireOwnRun(runLog(), scout, 'scout-1')).toEqual({ id: '1', runId: 'scout-1' })
  })

  it.each([
    ['another agent’s run', scout, 'reader-1'],
    ['another agent’s run, to a caller that reads every run', reader, 'scout-1'],
    ['a run with no owner', reader, 'nobody-1'],
    ['a run that was never stored', scout, 'scout-2'],
    ['any run, to a request with no caller', null, 'scout-1'],
  ])('answers not found for %s', async (_, caller, runId) => {
    expect(await requireOwnRun(runLog(), caller, runId)).toBe('not-found')
  })
})

describe('reportItem', () => {
  it('adds the report under the caller’s own run and answers its id', async () => {
    const log = runLog()
    expect(await reportItem(log, scout, { ...REPORT, runId: 'scout-1' })).toEqual({
      status: 'reported',
      runId: 'scout-1',
      id: 'report-1',
    })
    expect(log.reports).toEqual([{ ...REPORT, id: 'report-1', run: '1' }])
  })

  it('stores nothing on a run that is not the caller’s, whatever it may read', async () => {
    const log = runLog()
    expect(await reportItem(log, reader, { ...REPORT, runId: 'scout-1' })).toBe('not-found')
    expect(await reportItem(log, null, { ...REPORT, runId: 'scout-1' })).toBe('not-found')
    expect(log.reports).toEqual([])
  })
})

describe('mayReportOn', () => {
  it('lets the caller report only on a stored run it owns', async () => {
    expect(await mayReportOn(runLog(), scout, '1')).toBe(true)
    expect(await mayReportOn(runLog(), scout, '2')).toBe(false)
    expect(await mayReportOn(runLog(), reader, '1')).toBe(false)
    expect(await mayReportOn(runLog(), reader, '3')).toBe(false)
    expect(await mayReportOn(runLog(), scout, '99')).toBe(false)
  })
})
