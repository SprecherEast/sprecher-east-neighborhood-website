import fs from 'node:fs'
import path from 'node:path'

import yaml from 'js-yaml'
import { afterAll, describe, expect, it } from 'vitest'

import { intelligenceSchemas } from '../src/modules/agents/testing/intelligenceSchemas.ts'
import { copyIntelligence, removeCopies, runCheck } from './check-intelligence-harness.mjs'

// The daily publishing run's plan (#2185): its schemas, and its eval cases held to the dates and
// limits they give, so a case can't teach a wrong order or a late publish.

afterAll(removeCopies)

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'intelligence')
const read = (name) =>
  yaml.load(fs.readFileSync(path.join(root, name), 'utf8'), { schema: yaml.JSON_SCHEMA })
const { cases } = read('evals/plan.yaml')
const pipeline = read('pipeline.yaml')
const { validator } = intelligenceSchemas()
const daysFrom = (from, to) => (Date.parse(to) - Date.parse(from)) / 86_400_000

describe('the plan output schema', () => {
  const check = validator('plan.schema.json')
  const item = {
    collection: 'events',
    id: 1,
    title: 'Skate night',
    action: 'make',
    reason: 'Next.',
  }

  it('takes one of the five actions, and none that publishes', () => {
    expect(check({ items: [item], stalled: [] }), JSON.stringify(check.errors)).toBe(true)
    expect(check({ items: [{ ...item, action: 'publish' }], stalled: [] })).toBe(false)
  })
})

describe('the plan input schema', () => {
  it('takes the limits the pipeline sets today', () => {
    const check = validator('plan-input.schema.json')
    const { maxPicturesPerRun, maxPublishedPerDay, stalledAfterDays, quietAfterDays } =
      pipeline.publishing
    const limits = {
      minLeadDays: pipeline.minLeadDays,
      maxPicturesPerRun,
      maxPublishedPerDay,
      stalledAfterDays,
      quietAfterDays,
    }
    expect(check({ ...cases[0].input, limits }), JSON.stringify(check.errors)).toBe(true)
  })
})

describe.each(cases.map((c) => [c.id, c]))('the case %s', (_id, { input, expected }) => {
  const { limits, runDate } = input
  const drafts = new Map(input.drafts.map((d) => [d.id, d]))
  const planned = expected.actions.map(({ id, action }) => ({ ...drafts.get(id), action }))
  const count = (...actions) => planned.filter((d) => actions.includes(d.action)).length

  it('plans every draft once, soonest day first, then the oldest filed', () => {
    const order = [...input.drafts].sort(
      (a, b) => (a.day ?? '9999').localeCompare(b.day ?? '9999') || a.filed.localeCompare(b.filed),
    )
    expect(expected.actions.map((a) => a.id)).toEqual(order.map((d) => d.id))
  })

  it('stays within the limits and drops exactly the events with too little notice', () => {
    expect(count('make')).toBeLessThanOrEqual(limits.maxPicturesPerRun)
    expect(count('make', 'ready') + input.publishedToday).toBeLessThanOrEqual(
      limits.maxPublishedPerDay,
    )
    for (const d of planned) {
      if (d.collection === 'events')
        expect(d.action === 'drop').toBe(daysFrom(runDate, d.day) < limits.minLeadDays)
      if (d.action === 'ready') expect(d.picture).not.toBeNull()
      if (d.action === 'make') expect(d.picture).toBeNull()
    }
  })

  it('names each link that has stopped, and no other', () => {
    const waiting = planned.filter((d) => ['ready', 'make', 'wait'].includes(d.action))
    const late = (day, limit) => day === null || daysFrom(day, runDate) > limit
    const stopped = [
      late(input.scoutLastRan, limits.stalledAfterDays) && 'scout',
      waiting.some((d) => late(d.filed, limits.stalledAfterDays)) && 'drafts',
      late(input.lastDecision, limits.quietAfterDays) && 'decisions',
    ]
    expect(expected.stalled).toEqual(stopped.filter(Boolean))
  })
})

describe('the intelligence check and the plan step', () => {
  it('fails when the publishing run has no limits', () => {
    const r = runCheck(
      copyIntelligence({
        'pipeline.yaml': (text) => text.replace(/^ {2}maxPublishedPerDay: .*\n/m, ''),
      }),
    )
    expect(r.status).toBe(1)
    expect(r.stdout + r.stderr).toContain('maxPublishedPerDay')
  })
})
