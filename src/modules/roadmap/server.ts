// Server-only entry: the use cases pages call, and the components pages render.
import 'server-only'

import type { Metadata } from 'next'

import { getPlanIssueFromAddress } from './application/getPlanIssue'
import { toPlanIssueMetadata } from './ui/planIssueMetadata'

export { getPlan } from './application/getPlan'
export { getMissionFromAddress, listMissionNumbers } from './application/getMission'
export { getPlanIssueFromAddress, listPlanIssueNumbers } from './application/getPlanIssue'

/**
 * The tab title and robots rule of a plan issue, for its own page and for the dialog it opens in
 * (#954). Both routes call this one function, so they can't drift.
 */
export async function planIssueMetadata(address: string): Promise<Metadata> {
  return toPlanIssueMetadata(await getPlanIssueFromAddress(address))
}

export { IssueDetail } from './ui/IssueDetail'
export { MissionPage } from './ui/MissionPage'
export { PlanSummary } from './ui/PlanSummary'
export { PlanTiles } from './ui/PlanTiles'
export { PlanFilterProvider } from './ui/PlanFilterProvider'
