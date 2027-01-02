/**
 * The alert of the off-site backup watch (#2287, ops/offsite-backup.md, "The alert"). The workflow's last job
 * is named with what the watch found (TITLES in backup-watch.mjs) and runs this: it fails the run, which is what
 * GitHub emails the owner about, unless he was already told the same thing within REMIND_HOURS and no healthy
 * run came since. The earlier runs are the record, so nothing is stored. When they can't be read, it alerts.
 *
 * Environment: RESULT (the title), REPO, GH_TOKEN (actions: read).
 */
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

import { TITLES } from './backup-watch.mjs'

/** An unchanged problem fails a run again after this long, as a reminder. */
export const REMIND_HOURS = 24

const PROBLEMS = Object.values(TITLES).filter((title) => title !== TITLES.fine)

/**
 * Whether an earlier run already told the owner `title`. `runs` are the watch's finished runs, newest first;
 * `jobsOf(run)` gives one run's jobs. A run that told him has a failed job with that name; one that found a
 * problem he already knew has a passed job with a problem's name; a passed run with neither was healthy.
 */
export function alreadyTold(title, runs, jobsOf, now = new Date()) {
  const since = now.getTime() - REMIND_HOURS * 3_600_000
  for (const run of runs) {
    if (Date.parse(run.created_at) < since) return false
    const found = jobsOf(run).find(
      (job) => PROBLEMS.includes(job.name) && job.conclusion !== 'skipped',
    )
    if (found?.name === title && found.conclusion === 'failure') return true
    if (!found && run.conclusion === 'success') return false
  }
  return false
}

/** `{ alert, line }` for a result: whether the run fails, and what it prints. `told` is asked only for a problem. */
export function decide(result, told) {
  if (result === TITLES.fine) return { alert: false, line: `${result}.` }
  let known = false
  try {
    known = told(result)
  } catch {
    console.log("The earlier runs can't be read, so this alerts.")
  }
  if (known) {
    const again = `The owner was told less than ${REMIND_HOURS} hours ago, so this run sends no email.`
    return { alert: false, line: `::warning title=Website backup::${result}. ${again}` }
  }
  const more = 'The warnings on this run say more. What to do: ops/offsite-backup.md, "The alert".'
  return { alert: true, line: `::error title=Website backup::${result}. ${more}` }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const runsPath = `repos/${process.env.REPO}/actions`
  const api = (path) =>
    JSON.parse(execFileSync('gh', ['api', `${runsPath}/${path}`], { encoding: 'utf8' }))
  const told = (title) =>
    alreadyTold(
      title,
      api('workflows/backup-watch.yml/runs?branch=main&status=completed&per_page=50').workflow_runs,
      (run) => api(`runs/${run.id}/jobs?per_page=50`).jobs,
    )
  const { alert, line } = decide(process.env.RESULT, told)
  console.log(line)
  if (alert) process.exitCode = 1
}
