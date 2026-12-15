import type { RawEpic, RawMilestone } from './types'

/*
 * The Roadmap's plan source port (decision 0026 §3.2): what the use cases ask of whatever holds
 * the plan, in their own words. The contract tests (`testing/planSourceContract.ts`) hold every
 * source to it. A source promises:
 *
 * - Milestones and epics come back whole: each epic with the sub-issues it lists, and nothing that
 *   is not an issue. A pull request is never an epic and never a sub-issue.
 * - A closed issue reads `done`, or `not-planned` when the tracker says it was closed as "we
 *   decided not to"; the tracker's own words for that never leave the source.
 * - A due date is a day: midnight UTC, the form the site's date helpers read as a day.
 * - Labels are plain names.
 * - Screening is not the source's job: it hands over everything, and `domain/screen.ts` decides
 *   what a visitor may see.
 * - A source that can't be read rejects, and the error's message holds no part of what the source
 *   answered. It never gives half a plan.
 *
 * The use cases never read the clock or the environment: the composition root (`server.ts`) does.
 */

/** The plan as the tracker holds it, before any rule is applied. */
export type PlanSource = {
  read(): Promise<{ milestones: RawMilestone[]; epics: RawEpic[] }>
}

/**
 * What a storage adapter offers the composition root (decision 0026, rule L12): its sources.
 * `data/adapter.ts` exports exactly one value of this type, and nothing else.
 */
export type RoadmapAdapter = {
  plan: PlanSource
}
