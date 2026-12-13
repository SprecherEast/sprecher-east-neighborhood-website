// The hourly off-site backup watch (#1577): the verdict on each answer, the retries, and the workflow's shape.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

import { judge, MAX_AGE_HOURS, STATUS_URL, TRIES, watch } from './backup-watch.mjs'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const NOW = new Date('2026-12-13T19:00:00Z')
const answer = (body, status = 200) => ({ status, body })
const hoursBefore = (hours) =>
  new Date(NOW.getTime() - hours * 3_600_000).toISOString().replace(/\.\d{3}Z$/, 'Z')

describe('judge', () => {
  it('passes a backup that is ok and was checked within the limit', () => {
    const verdict = judge(answer({ state: 'ok', checked: hoursBefore(1) }), NOW)
    expect(verdict.ok).toBe(true)
    expect(verdict.message).toContain('is ok')
  })

  it('passes a check just inside the limit and fails one just past it', () => {
    const inside = judge(answer({ state: 'ok', checked: hoursBefore(MAX_AGE_HOURS - 0.1) }), NOW)
    expect(inside.ok).toBe(true)
    const late = judge(answer({ state: 'ok', checked: hoursBefore(MAX_AGE_HOURS + 0.1) }), NOW)
    expect(late.ok).toBe(false)
    expect(late.message).toContain('daily check has stopped')
  })

  it('fails a failed backup and says when it was checked', () => {
    const verdict = judge(answer({ state: 'failed', checked: hoursBefore(1) }), NOW)
    expect(verdict.ok).toBe(false)
    expect(verdict.message).toContain(`check failed at ${hoursBefore(1)}`)
    expect(verdict.message).toContain('ops/offsite-backup.md')
  })

  it('fails a backup that is not set up', () => {
    const verdict = judge(answer({ state: 'not-set-up', checked: hoursBefore(1) }), NOW)
    expect(verdict.ok).toBe(false)
    expect(verdict.message).toContain('not set up')
  })

  it.each([
    ['no summary', { state: 'unknown' }],
    ['no body', null],
    ['an unknown state', { state: 'fine', checked: hoursBefore(1) }],
    ['a time in another form', { state: 'ok', checked: 'yesterday' }],
  ])('fails %s', (_, body) => {
    const verdict = judge(answer(body), NOW)
    expect(verdict.ok).toBe(false)
    expect(verdict.message).toContain('no readable off-site backup summary')
  })

  it('fails when the site answers with an error or not at all', () => {
    expect(judge(answer(null, 502), NOW).message).toContain('HTTP 502')
    expect(judge({ error: true }, NOW).message).toContain('did not answer')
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
    expect(verdict.ok).toBe(true)
    expect(calls).toEqual([STATUS_URL, STATUS_URL])
    expect(STATUS_URL).toBe('https://sprechereast.com/api/status/backup')
  })

  it(`tries ${TRIES} times before it fails, so a restart for a deploy is not an alert`, async () => {
    const { calls, fetchImpl } = site(['down'])
    const verdict = await watch(options(fetchImpl))
    expect(verdict.ok).toBe(false)
    expect(calls).toHaveLength(TRIES)
  })
})

describe('backup-watch.yml', () => {
  const workflow = yaml.load(
    fs.readFileSync(path.join(ROOT, '.github/workflows/backup-watch.yml'), 'utf8'),
  )
  const job = workflow.jobs.watch
  const text = fs.readFileSync(path.join(ROOT, '.github/workflows/backup-watch.yml'), 'utf8')

  it('runs every hour, and by hand', () => {
    expect(workflow.on.schedule).toEqual([{ cron: '23 * * * *' }])
    expect(workflow.on).toHaveProperty('workflow_dispatch')
  })

  it('holds no secret, names no environment and asks only to read', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' })
    expect(job.environment).toBeUndefined()
    expect(job.permissions).toBeUndefined()
    expect(text).not.toMatch(/secrets\.|environment:/)
  })

  it('runs the watch script, without keeping the checkout token', () => {
    const checkout = job.steps.find((step) => String(step.uses).startsWith('actions/checkout@'))
    expect(checkout.with['persist-credentials']).toBe(false)
    expect(job.steps.at(-1).run).toBe('node .github/scripts/backup-watch.mjs')
  })
})
