/**
 * The watch of the off-site backup (#1577, #2287, ops/offsite-backup.md, "The alert"), run by
 * `.github/workflows/backup-watch.yml`. It reads the public summary the server writes after every check
 * (ops/offsite-health.sh), at `/api/status/backup`, and gives the workflow its result: one of TITLES, or
 * nothing when the site did not answer this runner, so the workflow asks again from others. `backup-alert.mjs`
 * turns a result into the alert. It needs no secret and reaches nothing but the public address; the text it
 * prints is fixed words and the time of the check, never anything else the answer holds.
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

/**
 * What a check can find, in the words of GitHub's email: it lists the failed job by name, and the workflow
 * names the alert job with one of these. `noAnswer` is also written in the workflow; a test ties them.
 */
export const TITLES = Object.freeze({
  fine: 'The website backup is fine',
  failed: 'The website backup failed or is out of date',
  notSetUp: 'The website backup is not set up',
  stopped: 'The website backup is no longer being checked',
  wrongClock: 'The website server has the wrong time, so its backup check is unreliable',
  noSummary: 'The website has no report on its backup',
  noAnswer: 'The website did not answer, so its backup was not checked',
})

const NO_SUMMARY =
  'The server has no readable off-site backup summary: its check has not run, or its file is missing.'

/**
 * The verdict on one answer: `{ title, message }`. `answer` is `{ status, body }` from the site, or
 * `{ error: true }` when the site did not answer at all. An error page counts as no answer too: it says
 * nothing about the backup. Pure.
 */
export function judge(answer, now = new Date()) {
  const fail = (title, message) => ({ title, message: `${message} What to do: ${RUNBOOK}.` })
  if (answer.error) {
    return fail(
      TITLES.noAnswer,
      `The site did not answer the backup status address, ${UNKNOWN_STATE}`,
    )
  }
  if (answer.status !== 200) {
    const status = Number(answer.status)
    return fail(
      TITLES.noAnswer,
      `The site answered the backup status address with HTTP ${status}, ${UNKNOWN_STATE}`,
    )
  }
  const body = answer.body && typeof answer.body === 'object' ? answer.body : {}
  if (!isBackupState(body.state) || !isCheckedTime(body.checked)) {
    return fail(TITLES.noSummary, NO_SUMMARY)
  }
  const checked = body.checked
  const hoursAgo = (now.getTime() - Date.parse(checked)) / 3_600_000
  if (hoursAgo < -CLOCK_SLACK_MINUTES / 60) {
    const ahead = `which is ahead of now: its clock is wrong.`
    return fail(TITLES.wrongClock, `The server's last off-site check says ${checked}, ${ahead}`)
  }
  if (body.state === 'failed') {
    return fail(TITLES.failed, `The off-site backup check failed at ${checked}.`)
  }
  if (body.state === 'not-set-up') {
    return fail(
      TITLES.notSetUp,
      `The off-site backup is not set up on the server (checked at ${checked}).`,
    )
  }
  if (hoursAgo > MAX_AGE_HOURS) {
    const late = `more than ${MAX_AGE_HOURS} hours ago: its regular check has stopped.`
    return fail(
      TITLES.stopped,
      `The server last checked the off-site backup at ${checked}, ${late}`,
    )
  }
  return { title: TITLES.fine, message: `The off-site backup is ok (checked at ${checked}).` }
}

/** One answer from the site, or `{ error: true }`. */
async function ask(fetchImpl) {
  try {
    const response = await fetchImpl(STATUS_URL, {
      headers: { 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const body = await response.json().catch((error) => {
      if (error instanceof SyntaxError) return null // an answer, but not a summary
      throw error // it stopped halfway, which is no answer
    })
    return { status: response.status, body }
  } catch {
    return { error: true }
  }
}

/**
 * Asks up to TRIES times, WAIT_MS apart, until the backup is fine, so a site restarting for a deploy is not an
 * alert. Otherwise returns the last answer: silence after it doesn't take back a problem the site reported.
 */
export async function watch({ fetchImpl = fetch, sleep, now = () => new Date() } = {}) {
  const pause = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  let verdict
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    const latest = judge(await ask(fetchImpl), now())
    if (latest.title === TITLES.fine) return latest
    if (!verdict || latest.title !== TITLES.noAnswer) verdict = latest
    if (attempt < TRIES) await pause(WAIT_MS)
  }
  return verdict
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { title, message } = await watch()
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${title}\n\n${message}\n`)
  }
  if (title !== TITLES.noAnswer && process.env.GITHUB_OUTPUT) {
    const output = title === TITLES.fine ? 'fine' : 'problem'
    appendFileSync(process.env.GITHUB_OUTPUT, `${output}=${title}\n`)
  }
  console.log(title === TITLES.fine ? message : `::warning title=Website backup::${message}`)
}
