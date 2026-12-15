import type { PublishedReads, RunLog, RunUpkeep } from '../../domain/ports'
import { deleteExpiredRuns } from './deleteExpiredRuns'
import { refreshAfterItem, refreshEveryKeeper, refreshKeepers } from './keepers'

/**
 * The run log's upkeep (decision 0026 §3.2, #1931), bound to one request's run log and the areas'
 * published reads: the flows its keeper hooks and its hourly task ask of the core. `cms.ts` binds
 * them to the adapter and the suggestion contracts; the use cases' tests run them on the fakes.
 */
export const runUpkeep = (runLog: RunLog, published: PublishedReads): RunUpkeep => ({
  refreshKeepers: (which) => refreshKeepers(runLog, published, which),
  refreshEveryKeeper: () => refreshEveryKeeper(runLog, published),
  refreshAfterItem: (item, how) => refreshAfterItem(runLog, published, item, how),
  deleteExpiredRuns: (now) => deleteExpiredRuns(runLog, published, now),
})
