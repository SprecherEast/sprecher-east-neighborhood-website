// Server-only entry: the composition root (decision 0026 §1.4 and §3.2). It binds the use cases to
// the GitHub adapter and exports them, and the components pages render. The per-request memo
// (`platform/service/next`), the build-phase check and the clock stay here, at the edge, out of the
// use cases.
import 'server-only'

import type { Metadata } from 'next'
import { PHASE_PRODUCTION_BUILD } from 'next/constants'

import { oncePerRequest } from '@/platform/service/next'

import * as mission from './application/getMission'
import { loadPlan } from './application/getPlan'
import * as planIssue from './application/getPlanIssue'
import { roadmapAdapter } from './data/adapter'
import { toPlanIssueMetadata } from './ui/planIssueMetadata'

/**
 * The public plan, read once per request (the page and its metadata share it). At run time a failed
 * read throws, so Next keeps the last good page; while building, it gives an empty plan, so a deploy
 * never fails because GitHub was out of reach.
 */
export const getPlan = oncePerRequest(() =>
  loadPlan(roadmapAdapter.plan, {
    now: new Date().toISOString(),
    ifUnreadable: process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD ? 'empty-plan' : 'fail',
  }),
)

/** A mission the public plan lists, with the time it was read at, or `undefined` */
export async function getMissionFromAddress(value: string) {
  const found = await mission.getMissionFromAddress(getPlan, value)
  return found && { mission: found, now: new Date() }
}

export const listMissionNumbers = () => mission.listMissionNumbers(getPlan)
export const getPlanIssueFromAddress = (value: string) =>
  planIssue.getPlanIssueFromAddress(getPlan, value)
export const listPlanIssueNumbers = () => planIssue.listPlanIssueNumbers(getPlan)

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
