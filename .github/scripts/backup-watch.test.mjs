// The off-site backup watch (#1577, #2287): the verdict on each answer, the retries, and the workflow's shape.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

import { BUDGET_MS } from './backup-alert.mjs'
import {
  CLOCK_SLACK_MINUTES,
  judge,
  MAX_AGE_HOURS,
  STATUS_URL,
  TITLES,
  TRIES,
  watch,
} from './backup-watch.mjs'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const NOW = new Date('2026-12-13T19:00:00Z')
const answer = (body, status = 200) => ({ status, body })
const hoursBefore = (hours) =>
  new Date(NOW.getTime() - hours * 3_600_000).toISOString().replace(/\.\d{3}Z$/, 'Z')

describe('judge', () => {
  it('passes a backup that is ok and was checked within the limit', () => {
    const verdict = judge(answer({ state: 'ok', checked: hoursBefore(1) }), NOW)
    expect(verdict.title).toBe(TITLES.fine)
    expect(verdict.message).toContain('is ok')
  })

  it('passes a check just inside the limit and fails one just past it', () => {
    const inside = judge(answer({ state: 'ok', checked: hoursBefore(MAX_AGE_HOURS - 0.1) }), NOW)
    expect(inside.title).toBe(TITLES.fine)
    const late = judge(answer({ state: 'ok', checked: hoursBefore(MAX_AGE_HOURS + 0.1) }), NOW)
    expect(late.title).toBe(TITLES.stopped)
    expect(late.message).toContain('regular check has stopped')
  })

  it('passes a check a little ahead of now, and fails one far ahead (a server clock gone wrong)', () => {
    const slack = CLOCK_SLACK_MINUTES / 60
    const near = judge(answer({ state: 'ok', checked: hoursBefore(-slack / 2) }), NOW)
    expect(near.title).toBe(TITLES.fine)
    const far = judge(answer({ state: 'ok', checked: hoursBefore(-24) }), NOW)
    expect(far.title).toBe(TITLES.wrongClock)
    expect(far.message).toContain('clock is wrong')
  })

  it('allows one interval of the server check and some slack, never less (ops/install-offsite-backup.sh)', () => {
    const installer = fs.readFileSync(path.join(ROOT, 'ops/install-offsite-backup.sh'), 'utf8')
    const every = Number(/^15 \*\/(\d+) \* \* \* root .*\$HEALTH_SCRIPT/m.exec(installer)?.[1])
    expect(every).toBeGreaterThan(0)
    expect(MAX_AGE_HOURS).toBeGreaterThanOrEqual(every + 1)
    expect(MAX_AGE_HOURS).toBeLessThanOrEqual(every + 4)
  })

  it('fails a failed backup and says when it was checked', () => {
    const verdict = judge(answer({ state: 'failed', checked: hoursBefore(1) }), NOW)
    expect(verdict.title).toBe(TITLES.failed)
    expect(verdict.message).toContain(`check failed at ${hoursBefore(1)}`)
    expect(verdict.message).toContain('ops/offsite-backup.md')
  })

  it('fails a backup that is not set up', () => {
    const verdict = judge(answer({ state: 'not-set-up', checked: hoursBefore(1) }), NOW)
    expect(verdict.title).toBe(TITLES.notSetUp)
    expect(verdict.message).toContain('not set up')
  })

  it.each([
    ['no summary', { state: 'unknown' }],
    ['no body', null],
    ['an unknown state', { state: 'fine', checked: hoursBefore(1) }],
    ['a time in another form', { state: 'ok', checked: 'yesterday' }],
  ])('fails %s', (_, body) => {
    const verdict = judge(answer(body), NOW)
    expect(verdict.title).toBe(TITLES.noSummary)
    expect(verdict.message).toContain('no readable off-site backup summary')
  })

  it('calls an error page and silence alike no answer: neither says how the backup is', () => {
    const page = judge(answer(null, 502), NOW)
    expect(page.title).toBe(TITLES.noAnswer)
    expect(page.message).toContain('HTTP 502')
    const silence = judge({ error: true }, NOW)
    expect(silence.title).toBe(TITLES.noAnswer)
    expect(silence.message).toContain('did not answer')
  })

  it('never repeats anything the answer holds but the time of the check', () => {
    const body = { state: 'failed', checked: hoursBefore(1), detail: 'secret-path-or-name' }
    expect(judge(answer(body), NOW).message).not.toContain('secret-path-or-name')
    const odd = judge(answer({ state: '<b>odd</b>', checked: '<script>' }), NOW).message
    expect(odd).not.toContain('<')
  })
})

describe('watch', () => {
  const site = (answers) => {
    const calls = []
    const fetchImpl = async (url) => {
      calls.push(url)
      const next = answers[Math.min(calls.length, answers.length) - 1]
      if (next === 'down') throw new Error('connection refused')
      return { status: next.status, json: async () => next.body }
    }
    return { calls, fetchImpl }
  }
  const options = (fetchImpl) => ({ fetchImpl, sleep: async () => {}, now: () => NOW })

  it('reads the public status address and stops at the first good answer', async () => {
    const { calls, fetchImpl } = site(['down', answer({ state: 'ok', checked: hoursBefore(1) })])
    const verdict = await watch(options(fetchImpl))
    expect(verdict.title).toBe(TITLES.fine)
    expect(calls).toEqual([STATUS_URL, STATUS_URL])
    expect(STATUS_URL).toBe('https://sprechereast.com/api/status/backup')
  })

  it('fails an answer that is not JSON, as no readable summary', async () => {
    const fetchImpl = async () => ({
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token <')
      },
    })
    const verdict = await watch(options(fetchImpl))
    expect(verdict.title).toBe(TITLES.noSummary)
    expect(verdict.message).toContain('no readable off-site backup summary')
  })

  it('takes an answer that stops halfway for no answer', async () => {
    const fetchImpl = async () => ({
      status: 200,
      json: async () => {
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
      },
    })
    expect((await watch(options(fetchImpl))).title).toBe(TITLES.noAnswer)
  })

  it('keeps a problem the site reported when it then goes silent, and lets a later good answer clear it', async () => {
    const failed = answer({ state: 'failed', checked: hoursBefore(1) })
    const silent = await watch(options(site([failed, 'down']).fetchImpl))
    expect(silent.title).toBe(TITLES.failed)
    const cleared = [failed, 'down', answer({ state: 'ok', checked: hoursBefore(1) })]
    expect((await watch(options(site(cleared).fetchImpl))).title).toBe(TITLES.fine)
  })

  it(`tries ${TRIES} times before it gives up, so a restart for a deploy is no finding`, async () => {
    const { calls, fetchImpl } = site(['down'])
    const verdict = await watch(options(fetchImpl))
    expect(verdict.title).toBe(TITLES.noAnswer)
    expect(calls).toHaveLength(TRIES)
  })
})

describe('backup-watch.yml', () => {
  const text = fs.readFileSync(path.join(ROOT, '.github/workflows/backup-watch.yml'), 'utf8')
  const workflow = yaml.load(text)
  const { ask, again, alert } = workflow.jobs
  const jobs = Object.values(workflow.jobs)
  const checkouts = jobs.map((job) =>
    job.steps.find((step) => String(step.uses).startsWith('actions/checkout@')),
  )
  const WATCH = 'node .github/scripts/backup-watch.mjs'

  it('asks for a run every hour, and runs by hand', () => {
    expect(workflow.on.schedule).toEqual([{ cron: '23 * * * *' }])
    expect(workflow.on).toHaveProperty('workflow_dispatch')
  })

  it('holds no secret, names no environment and asks only to read', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' })
    expect(ask.permissions).toBeUndefined()
    expect(again.permissions).toBeUndefined()
    expect(alert.permissions).toEqual({ contents: 'read', actions: 'read' })
    for (const job of jobs) expect(job.environment).toBeUndefined()
    expect(text).not.toMatch(/secrets\.|environment:/)
  })

  it('never keeps the checkout token', () => {
    for (const checkout of checkouts) expect(checkout.with['persist-credentials']).toBe(false)
  })

  it('asks from one runner, and from fresh ones only when the site did not answer', () => {
    expect(ask.steps.at(-1).run).toBe(WATCH)
    expect(ask['continue-on-error']).toBeUndefined() // a crash must fail the run
    expect(again.if).toBe("needs.ask.outputs.problem == '' && needs.ask.outputs.fine == ''")
    expect(again.steps.at(-1).run).toBe(WATCH)
    expect(again['continue-on-error']).toBe(true)
    expect(again.strategy['fail-fast']).toBe(false)
  })

  it('names the alert with what was found, a problem before a fine backup', () => {
    const outputs = {
      problem: '${{ steps.read.outputs.problem }}',
      fine: '${{ steps.read.outputs.fine }}',
    }
    expect(ask.outputs).toEqual(outputs)
    expect(again.outputs).toEqual(outputs)
    const found = ['ask.outputs.problem', 'again.outputs.problem', 'again.outputs.fine']
    const names = [...found.map((output) => `needs.${output}`), `'${TITLES.noAnswer}'`]
    expect(alert.name).toBe(`\${{ ${names.join(' || ')} }}`)
  })

  it('stops a step that hangs, which fails the run, before its job runs out, which only cancels it', () => {
    for (const job of jobs) {
      const limits = job.steps.map((step) => step['timeout-minutes'])
      for (const limit of limits) expect(limit).toBeGreaterThan(0)
      expect(limits.reduce((sum, limit) => sum + limit, 0)).toBeLessThan(job['timeout-minutes'])
    }
    const wait = again.steps[0]['timeout-minutes']
    expect(wait).toBeGreaterThan(Math.max(...again.strategy.matrix.minutes))
  })

  it('runs the alert on anything but a fine backup, under the name it reports', () => {
    expect(alert.needs).toEqual(['ask', 'again'])
    expect(alert.if).toBe(
      "${{ !cancelled() && needs.ask.result == 'success' && needs.ask.outputs.fine == '' }}",
    )
    expect(alert['continue-on-error']).toBeUndefined()
    expect(alert.steps.at(-1).env.RESULT).toBe(alert.name)
    expect(alert.steps.at(-1).run).toBe('node .github/scripts/backup-alert.mjs')
  })

  it("gives up on a slow GitHub, and alerts, before the alert step's limit", () => {
    expect(BUDGET_MS).toBeLessThanOrEqual((alert.steps.at(-1)['timeout-minutes'] * 60_000) / 2)
  })

  it("has titles that fit a job's name and a workflow expression", () => {
    for (const title of Object.values(TITLES)) expect(title).toMatch(/^[A-Z][A-Za-z ,]+$/)
  })

  it('runs the summary format with Node alone: that file imports nothing (the boundaries lint skips .js)', () => {
    const file = path.join(ROOT, 'src/platform/lib/offsiteBackupSummary.js')
    const format = fs.readFileSync(file, 'utf8')
    expect(format).not.toMatch(/^\s*import\b|^\s*export\b[^;]*\bfrom\b|\brequire\(|\bimport\(/m)
  })

  it('checks out every file of the repository that the scripts import', () => {
    const scripts = ['.github/scripts/backup-watch.mjs', '.github/scripts/backup-alert.mjs']
    const imported = scripts.flatMap((script) =>
      [...fs.readFileSync(path.join(ROOT, script), 'utf8').matchAll(/from '(\.[^']+)'/g)].map(
        ([, file]) => path.relative(ROOT, path.resolve(ROOT, path.dirname(script), file)),
      ),
    )
    expect(imported.length).toBeGreaterThan(0)
    for (const checkout of checkouts) {
      const listed = checkout.with['sparse-checkout'].trim().split('\n')
      for (const file of ['package.json', ...scripts, ...imported]) {
        expect(listed).toContain(`/${file}`)
      }
    }
  })
})
