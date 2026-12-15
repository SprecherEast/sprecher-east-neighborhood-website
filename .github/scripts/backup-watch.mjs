/**
 * The hourly watch of the off-site backup (#1577, ops/offsite-backup.md, "The alert"), run by
 * `.github/workflows/backup-watch.yml`. It reads the public summary the server writes after every check
 * (ops/offsite-health.sh), at `/api/status/backup`, and fails the run unless the backup is ok and was checked
 * within MAX_AGE_HOURS. A failed scheduled run is what GitHub emails the owner about, so the run's failure is
 * the alert. It needs no secret and reaches nothing but the public address; the text it prints is fixed words
 * and the time of the check, never anything else the answer holds.
 */
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

import { isBackupState, isCheckedTime } from '../../src/platform/lib/offsiteBackupSummary.js'

export const STATUS_URL = 'https://sprechereast.com/api/status/backup'
/**
 * The server checks every 6 hours (00:15, 06:15, 12:15 and 18:15 UTC), after the weekly run and at every
 * deploy: one interval and two hours of slack. A test ties it to the installer's cron line.
 */
export const MAX_AGE_HOURS = 8
/** A check time further ahead than this means the server's clock is wrong, so the summary can't be trusted. */
export const CLOCK_SLACK_MINUTES = 10
export const TRIES = 3
const WAIT_MS = 30_000
const TIMEOUT_MS = 20_000

const RUNBOOK = 'ops/offsite-backup.md, "The alert"'
const UNKNOWN_STATE = "so the backup's state is unknown."
const NO_SUMMARY =
  'The server has no readable off-site backup summary: its check has not run, or its file is missing.'

/**
 * The verdict on one answer: `{ ok, message }`. `answer` is `{ status, body }` from the site, or
 * `{ error: true }` when the site did not answer at all. Pure.
 */
export function judge(answer, now = new Date()) {
  const fail = (message) => ({ ok: false, message: `${message} What to do: ${RUNBOOK}.` })
  if (answer.error) {
    return fail(`The site did not answer the backup status address, ${UNKNOWN_STATE}`)
  }
  if (answer.status !== 200) {
    const status = Number(answer.status)
    return fail(`The site answered the backup status address with HTTP ${status}, ${UNKNOWN_STATE}`)
  }
  const body = answer.body && typeof answer.body === 'object' ? answer.body : {}
  if (!isBackupState(body.state) || !isCheckedTime(body.checked)) {
    return fail(NO_SUMMARY)
  }
  const checked = body.checked
  const hoursAgo = (now.getTime() - Date.parse(checked)) / 3_600_000
  if (hoursAgo < -CLOCK_SLACK_MINUTES / 60) {
    const ahead = `which is ahead of now: its clock is wrong.`
    return fail(`The server's last off-site check says ${checked}, ${ahead}`)
  }
  if (body.state === 'failed') {
    return fail(`The off-site backup check failed at ${checked}.`)
  }
  if (body.state === 'not-set-up') {
    return fail(`The off-site backup is not set up on the server (checked at ${checked}).`)
  }
  if (hoursAgo > MAX_AGE_HOURS) {
    const late = `more than ${MAX_AGE_HOURS} hours ago: its regular check has stopped.`
    return fail(`The server last checked the off-site backup at ${checked}, ${late}`)
  }
  return { ok: true, message: `The off-site backup is ok (checked at ${checked}).` }
}

/** One answer from the site, or `{ error: true }`. */
async function ask(fetchImpl) {
  try {
    const response = await fetchImpl(STATUS_URL, {
      headers: { 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const body = await response.json().catch(() => null)
    return { status: response.status, body }
  } catch {
    return { error: true }
  }
}

/**
 * Asks up to TRIES times, WAIT_MS apart, so a site restarting for a deploy is not an alert, and returns the last
 * verdict.
 */
export async function watch({ fetchImpl = fetch, sleep, now = () => new Date() } = {}) {
  const pause = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  let verdict
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    verdict = judge(await ask(fetchImpl), now())
    if (verdict.ok) return verdict
    if (attempt < TRIES) await pause(WAIT_MS)
  }
  return verdict
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const verdict = await watch()
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Off-site backup\n\n${verdict.message}\n`)
  }
  if (verdict.ok) {
    console.log(verdict.message)
  } else {
    console.log(`::error title=Off-site backup::${verdict.message}`)
    process.exitCode = 1
  }
}
