import { inMemoryRunLog } from './inMemoryRunLog'
import { describeRunLogContract, REPORT } from './runLogContract'

/** The in-memory fake against the run log's storage contract. */
describeRunLogContract('the in-memory fake', async () => {
  const runs = {
    own: { id: '1', runId: 'scout-own' },
    others: { id: '2', runId: 'scout-others' },
    ownerless: { id: '3', runId: 'scout-ownerless' },
  }
  const linksSince = '2000-01-01T00:00:00.000Z'
  const runLog = inMemoryRunLog(
    [
      { ...runs.own, agent: '10' },
      { ...runs.others, agent: '11' },
      { ...runs.ownerless, agent: null },
    ],
    '10',
    { linksSince },
  )
  let next = 100
  return {
    runLog,
    agentId: '10',
    otherAgentId: '11',
    runs,
    reportsOn: async (run) =>
      runLog.reports.filter((report) => report.run === run).map((report) => report.summary),
    linksSince,
    seedRun: async (runId, storedAt, mark) => {
      const id = String(next++)
      runLog.runs.push({ id, runId, agent: null, storedAt, ...(mark ? { mark } : {}) })
      return { id, runId, storedAt, isKeeper: mark?.isKeeper === true }
    },
    seedReport: async (run, target) => {
      const id = String(next++)
      runLog.reports.push({
        ...REPORT,
        id,
        run,
        targetCollection: target?.kind ?? null,
        targetId: target?.item ?? null,
      })
      return id
    },
  }
})
