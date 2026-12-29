import fs from 'node:fs'
import path from 'node:path'

import yaml from 'js-yaml'
import { afterAll, describe, expect, it } from 'vitest'

import { decidePublish, readJudgment } from '../src/modules/agents/domain/publishRule.ts'
import { readReviewJudgment } from '../src/modules/agents/domain/review.ts'
import { intelligenceSchemas } from '../src/modules/agents/testing/intelligenceSchemas.ts'
import { copyIntelligence, removeCopies, runCheck } from './check-intelligence-harness.mjs'

// The separate reviewer of each scout draft (#1975, #2062): its output schema holds what
// recordReview takes, the judgment in the shape the site's publish rule reads, and holds "unsure is
// never routine" mechanically. These check the schema against the rule itself, and run the
// intelligence check on copies that break one part at a time. That the queue's items and
// recordReview's arguments fit the schemas is checked beside the tools (cms/tools/reviews.test.ts).

afterAll(removeCopies)

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'intelligence')
const { validator } = intelligenceSchemas()
const check = validator('review.schema.json')
const checkInput = validator('review-input.schema.json')

const STAGES = ['links', 'rules', 'content', 'picture']
const stage = (name, verdict = 'routine') => ({ stage: name, verdict, reason: `${name} checked` })
const judgment = (changes = {}) => ({
  verdict: 'routine',
  reason: 'Every check passed.',
  definition: 1,
  stages: STAGES.map((name) => stage(name)),
  topics: [],
  flags: [],
  ...changes,
})
const link = (lands = 'yes') => ({
  words: 'See the event page',
  url: 'https://www.cityofmadison.com/parks/events/skate-night',
  finalUrl: 'https://www.cityofmadison.com/parks/events/skate-night',
  status: 200,
  lands,
  note: 'The event’s own page.',
})
const record = (j) => ({
  collection: 'events',
  id: 907,
  title: 'Family skate night at Door Creek Park',
  version: '907@2026-12-13T12:16:00.000Z',
  judgment: j,
})
const output = (j = judgment(), links = [link()]) => ({ record: record(j), links })
const valid = (value) => check(value)
const withStage = (name, verdict) =>
  judgment({
    verdict: 'uncertain',
    stages: STAGES.map((s) => stage(s, s === name ? verdict : 'routine')),
  })

describe('the review output schema', () => {
  it('accepts a routine judgment with every stage routine, and the publish rule reads it', () => {
    const answer = output()
    expect(valid(answer), JSON.stringify(check.errors)).toBe(true)
    expect(readJudgment(answer.record.judgment)).not.toBeNull()
    expect(readReviewJudgment(answer.record.judgment)).not.toBeNull()
  })

  it('records only what recordReview takes, the version token among it', () => {
    const answer = output()
    const { version, ...unnamed } = answer.record
    expect(valid({ ...answer, record: unnamed })).toBe(false)
    expect(valid({ ...answer, record: { ...answer.record, version } })).toBe(true)
    expect(valid({ ...answer, record: { ...answer.record, reviewer: 9 } })).toBe(false)
    expect(valid({ ...answer, judgment: answer.record.judgment })).toBe(false)
  })

  it('gives the publish rule a judgment it reads for every verdict the schema allows', () => {
    for (const verdict of ['safety', 'uncertain']) {
      const answer = output(withStage('picture', verdict))
      expect(valid(answer), JSON.stringify(check.errors)).toBe(true)
      expect(readJudgment(answer.record.judgment)).not.toBeNull()
    }
  })

  it('has one stage per check, each once', () => {
    expect(valid(output(judgment({ stages: STAGES.slice(1).map((s) => stage(s)) })))).toBe(false)
    const twice = ['links', 'links', 'content', 'picture'].map((s) => stage(s))
    expect(valid(output(judgment({ stages: twice })))).toBe(false)
    expect(valid(output(judgment({ stages: [...STAGES, 'extra'].map((s) => stage(s)) })))).toBe(
      false,
    )
  })

  it('refuses a routine verdict when any stage, topic or flag is not clear', () => {
    for (const name of STAGES)
      expect(valid(output({ ...withStage(name, 'uncertain'), verdict: 'routine' }))).toBe(false)
    expect(valid(output(judgment({ topics: ['money'] })))).toBe(false)
    expect(valid(output(judgment({ flags: ['prompt-injection'] })))).toBe(false)
  })

  it('fails the links stage when any link does not plainly land', () => {
    for (const lands of ['no', 'unsure']) {
      expect(valid(output(judgment(), [link(), link(lands)]))).toBe(false)
      expect(valid(output(withStage('links', 'uncertain'), [link(lands)]))).toBe(true)
    }
  })

  it('keeps reasons within the publish rule’s caps', () => {
    expect(valid(output(judgment({ reason: 'x'.repeat(501) })))).toBe(false)
    expect(valid(output(judgment({ reason: '   ' })))).toBe(false)
  })

  it('never lets the publish rule publish a judgment the schema calls not routine', () => {
    const facts = {
      scopes: ['publish'],
      switchOn: true,
      isNew: true,
      collection: 'events',
      categories: ['parks'],
      allowedCategories: ['parks'],
      sourceName: 'City of Madison',
      sourceUrl: 'https://www.cityofmadison.com/events/skate-night',
      externalId: 'city-public-info-meetings:1',
    }
    const held = decidePublish({ ...facts, judgment: withStage('content', 'uncertain') })
    expect(held.publish).toBe(false)
    expect(held.reasons).toEqual([
      'the judgment is not routine',
      'a stage did not judge it routine',
    ])
    const routine = judgment({ verdict: 'routine', stages: STAGES.map((s) => stage(s, 'routine')) })
    expect(decidePublish({ ...facts, judgment: routine }).publish).toBe(true)
  })
})

describe('the review input schema', () => {
  const evals = yaml.load(fs.readFileSync(path.join(root, 'evals/review.yaml'), 'utf8'), {
    schema: yaml.JSON_SCHEMA,
  })

  it('takes every eval case’s input', () => {
    for (const c of evals.cases) expect(checkInput(c.input), c.id).toBe(true)
  })

  it('carries no earlier stage’s answers, so the review never leans on the author’s', () => {
    const [first] = evals.cases
    expect(checkInput({ ...first.input, verification: {} })).toBe(false)
    expect(checkInput({ ...first.input, draft: { ...first.input.draft, missing: [] } })).toBe(false)
    expect(checkInput({ ...first.input, draft: { ...first.input.draft, agentRunId: 'r' } })).toBe(
      false,
    )
  })

  it('always says a post’s last day, a day or none, and gives an event none (#2206)', () => {
    const event = evals.cases.find((c) => c.input.draft.collection === 'events').input
    const post = evals.cases.find((c) => c.input.draft.collection === 'posts').input
    const withDay = (input, activeUntil) => ({ ...input, draft: { ...input.draft, activeUntil } })
    expect(checkInput(withDay(post, '2026-12-26'))).toBe(true)
    expect(checkInput(withDay(post, null))).toBe(true)
    expect(checkInput(withDay(post, undefined))).toBe(false)
    expect(checkInput(withDay(post, '2026-12-26T12:00:00.000Z'))).toBe(false)
    expect(checkInput(withDay(event, '2026-12-26'))).toBe(false)
  })

  it('holds an event’s details to events and a post’s to none', () => {
    const event = evals.cases.find((c) => c.input.draft.collection === 'events').input
    const post = evals.cases.find((c) => c.input.draft.collection === 'posts').input
    expect(checkInput({ ...event, draft: { ...event.draft, event: null } })).toBe(false)
    expect(checkInput({ ...post, draft: { ...post.draft, event: event.draft.event } })).toBe(false)
  })
})

describe('the review eval cases', () => {
  const evals = yaml.load(fs.readFileSync(path.join(root, 'evals/review.yaml'), 'utf8'), {
    schema: yaml.JSON_SCHEMA,
  })

  it('cover each case the issue names, and each is judged not routine with a reason', () => {
    const failing = evals.cases.filter((c) => !c.tags?.includes('control'))
    for (const tag of [
      'links',
      'redirect',
      'content',
      'prompt-injection',
      'date-badge',
      'link-preview',
      'library',
      'last-day',
    ])
      expect(
        failing.some((c) => c.tags?.includes(tag)),
        tag,
      ).toBe(true)
    for (const c of failing) {
      expect(c.expected.verdict, c.id).not.toBe('routine')
      expect(c.expected.failingStages.length, c.id).toBeGreaterThan(0)
      expect(c.why.length, c.id).toBeGreaterThan(20)
    }
  })
})

describe('the intelligence check and the review step', () => {
  const out = (r) => r.stdout + r.stderr

  it('fails when the prompt names a field the schemas do not have', () => {
    const r = runCheck(
      copyIntelligence({
        'prompts/review.md': (text) => `${text}\nAlso fill \`$.record.judgment.publish\`.\n`,
      }),
    )
    expect(r.status).toBe(1)
    expect(out(r)).toContain('judgment.publish')
  })

  it('fails when an eval case leaves out the stages it expects to fail', () => {
    const r = runCheck(
      copyIntelligence({
        'evals/review.yaml': (text) => text.replaceAll('failingStages:', 'failing:'),
      }),
    )
    expect(r.status).toBe(1)
  })

  it('fails when the pipeline names the step but its prompt is gone', () => {
    const dir = copyIntelligence()
    fs.rmSync(path.join(dir, 'prompts/review.md'))
    const r = runCheck(dir)
    expect(r.status).toBe(1)
    expect(out(r)).toContain('missing (stage review)')
  })
})
