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

export const STATUS_URL = 'https://sprechereast.com/api/status/backup'
/** The server checks once a day (10:15 UTC), after the weekly run and at every deploy: a day and two hours of slack. */
export const MAX_AGE_HOURS = 26
export const TRIES = 3
const WAIT_MS = 30_000
const TIMEOUT_MS = 20_000

const UTC_SECOND = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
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
  const checked = UTC_SECOND.test(String(body.checked)) ? body.checked : null
  const checkedAt = checked ? Date.parse(checked) : NaN
  if (Number.isNaN(checkedAt)) {
    return fail(NO_SUMMARY)
  }
  if (body.state === 'failed') {
    return fail(`The off-site backup check failed at ${checked}.`)
  }
  if (body.state === 'not-set-up') {
    return fail(`The off-site backup is not set up on the server (checked at ${checked}).`)
  }
  if (body.state !== 'ok') {
    return fail(NO_SUMMARY)
  }
  if ((now.getTime() - checkedAt) / 3_600_000 > MAX_AGE_HOURS) {
    const late = `more than ${MAX_AGE_HOURS} hours ago: its daily check has stopped.`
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
