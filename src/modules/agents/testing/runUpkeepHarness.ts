import type { RichTextValue } from '@/platform/lib'
import {
  inMemoryEventSuggestions,
  inMemoryPostSuggestions,
} from '@/platform/lib/testing/inMemorySuggestions'

import type { PublishedReads } from '../domain/ports'
import { type FakeRun, type FakeRunLogOptions, inMemoryRunLog } from './inMemoryRunLog'
import { REPORT } from './runLogContract'

/*
 * The run log upkeep's world for its use-case tests (#1931): the in-memory run log, and the
 * kernel's in-memory suggestions for events and posts (#1870), whose published reads are all the
 * upkeep is given, as `cms.ts` gives it the areas' reads alone.
 */

/** How an item was filed: the run that suggested it, the run it was reviewed from, and whether it went live. */
type Filed = { agentRunId: string; sourceRunId?: string | null; publish: boolean }

/** Fresh fakes holding these runs, and ways to file items and reports on them. */
export function upkeepWorld(runs: readonly FakeRun[], options?: FakeRunLogOptions) {
  const posts = inMemoryPostSuggestions()
  const events = inMemoryEventSuggestions()
  const runLog = inMemoryRunLog(runs, '10', options)
  const published: PublishedReads = { events: events.published, posts: posts.published }
  let filed = 0

  /** Files an item as an agent's suggestion would be; its id. */
  async function file(
    kind: 'posts' | 'events',
    title: string,
    { agentRunId, sourceRunId = null, publish }: Filed,
  ) {
    filed++
    const suggestion = {
      title,
      slug: `item-${filed}`,
      summary: title,
      body: {} as RichTextValue,
      categoryIds: [],
      imageId: null,
      sourceName: 'City of Madison',
      sourceUrl: `https://www.cityofmadison.com/news/${filed}`,
      externalId: `city:${filed}`,
      contentHash: String(filed).padStart(64, '0'),
      audience: [],
    }
    const filing = { publish, decision: 'Filed for the test.', agentRunId, sourceRunId }
    const answer =
      kind === 'posts'
        ? await posts.intake.store(suggestion, filing)
        : await events.intake.store(
            {
              ...suggestion,
              day: '2026-12-20',
              timeStart: null,
              timeEnd: null,
              venue: 'Park',
              address: null,
            },
            filing,
          )
    if (answer.status !== 'stored') throw new Error(`The test item was ${answer.status}.`)
    return answer.id
  }

  /** Adds a report on the run stored under `run`, pointing at an item. */
  function report(run: string, kind: 'posts' | 'events', item: string) {
    runLog.reports.push({
      ...REPORT,
      id: `report-${runLog.reports.length + 1}`,
      run,
      targetCollection: kind,
      targetId: item,
    })
  }

  /** The run stored under this id, as the run log holds it now; undefined once deleted. */
  const runOf = (id: string) => runLog.runs.find((run) => run.id === id)

  return { runLog, published, posts, events, file, report, runOf }
}
