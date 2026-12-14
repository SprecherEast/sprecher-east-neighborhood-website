import { inMemoryRunLog } from './inMemoryRunLog'
import { describeRunLogContract } from './runLogContract'

/** The in-memory fake against the run log's storage contract. */
describeRunLogContract('the in-memory fake', async () => {
  const runs = {
    own: { id: '1', runId: 'scout-own' },
    others: { id: '2', runId: 'scout-others' },
    ownerless: { id: '3', runId: 'scout-ownerless' },
  }
  const runLog = inMemoryRunLog(
    [
      { ...runs.own, agent: '10' },
      { ...runs.others, agent: '11' },
      { ...runs.ownerless, agent: null },
    ],
    '10',
  )
  return {
    runLog,
    agentId: '10',
    otherAgentId: '11',
    runs,
    reportsOn: async (run) =>
      runLog.reports.filter((report) => report.run === run).map((report) => report.summary),
  }
})
