import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { dryRunCms } from '../lib/cms.mjs'
import { robotsChecker } from '../lib/fetchSource.mjs'
import { fakeAdapter } from '../lib/model.mjs'
import { runPipeline } from '../lib/pipeline.mjs'
import { curation, feedsHttp, verification } from './fixtures.mjs'
import { contract, contractOn } from './helpers.mjs'

// The lead time a new event needs (minLeadDays in pipeline.yaml): the runtime gives curate the
// run's date and the setting in `$.run`, so the rule in curate.md has the number to apply.

describe('the run facts curate is given', () => {
  it('has a lead time in pipeline.yaml that the schema accepts', () => {
    assert.equal(contract.pipeline.minLeadDays, 4)
  })

  it("puts the run's date and the lead time on every item, in the message curate reads", async () => {
    const http = feedsHttp()
    const cms = dryRunCms(null)
    cms.taxonomy = async () => [{ slug: 'community', title: 'Community', parent: null }]
    const seen = []
    const ask = fakeAdapter(({ stageId, item, message }) => {
      if (stageId === 'curate') seen.push({ item, message })
      return stageId === 'verify'
        ? verification()
        : curation({ decision: 'reject', reasons: ['Not about the area.'] })
    })
    await runPipeline({
      contract: contractOn('2026-10-25'),
      cms,
      ask,
      state: { sources: {}, seen: {} },
      http,
      robots: robotsChecker(http),
      repoCommit: 'a'.repeat(40),
      now: () => new Date('2026-10-25T17:00:00Z'),
    })
    assert.ok(seen.length > 0, 'curate ran at least once')
    for (const { item, message } of seen) {
      assert.deepEqual(item.run, { today: '2026-10-25', minLeadDays: 4 })
      assert.match(message, /"run":\{"today":"2026-10-25","minLeadDays":4\}/)
    }
  })
})
