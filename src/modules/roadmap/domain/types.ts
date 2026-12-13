/** An issue as the GitHub reader hands it over: only what the rules and the page need. */
export type RawIssue = {
  number: number
  title: string
  body: string
  /** `done` is closed as finished; `not-planned` is closed as "we decided not to" */
  state: PlanIssueState
  /** When it was opened, as GitHub gives it; `null` if GitHub gave none */
  createdAt: string | null
  /** When it was closed, as GitHub gives it; `null` while open */
  closedAt: string | null
  /** When it was last changed on GitHub (an edit, a comment, a label, a close); `null` if GitHub gave none */
  updatedAt: string | null
  labels: string[]
  milestoneNumber: number | null
  url: string
}

export type RawMilestone = {
  number: number
  title: string
  description: string
  state: 'open' | 'closed'
  dueOn: string | null
}

/** An epic and the issues GitHub lists as its sub-issues */
export type RawEpic = { epic: RawIssue; children: RawIssue[] }

export type PlanIssueState = 'open' | 'done' | 'not-planned'

export type PlanIssue = {
  number: number
  title: string
  state: PlanIssueState
  labels: string[]
  description: string
  url: string
  /** When it was opened; with `closedAt` it gives how many were open on each day */
  createdAt: string | null
  closedAt: string | null
  /** When it was last changed on GitHub; with `closedAt` it tells a mission's latest activity */
  updatedAt: string | null
}

export type PlanEpic = PlanIssue & { children: PlanIssue[] }

export type PlanMilestone = RawMilestone & { epics: PlanEpic[] }

/** What the use cases are handed to read the plan: the root decides how it is read, once per request */
export type ReadPlan = () => Promise<Plan>

export type Plan = {
  /** When we read the plan from GitHub (an ISO time), so the page can say how fresh it is */
  generatedAt: string
  milestones: PlanMilestone[]
  /** Epics that belong to no milestone */
  unscheduled: PlanEpic[]
  /** Issues left out because they are screened out, epics and their issues included */
  hiddenCount: number
}
