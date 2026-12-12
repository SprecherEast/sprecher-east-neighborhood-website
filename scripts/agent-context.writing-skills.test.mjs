/**
 * Load-trigger test for how we write skills (#1716): the skills part of the guideline on writing
 * rules moved to its own file, which loads when the work touches a skill or the evals check and no
 * longer for every guideline, role guide or note; nothing the old section said is lost.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { loadedFor } from './agent-context.mjs'
import { SOURCES } from './agent-context-limits.mjs'
import { GENERATED_DIR, buildRules, ruleName } from './agent-context-rules.mjs'
import { withinRuleLimit } from './agent-context.testkit.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const GUIDELINE = 'docs/guidelines/writing-skills.md'
const text = fs.readFileSync(path.join(root, GUIDELINE), 'utf8')
const built = buildRules(root)
const loads = (file) =>
  loadedFor(built.rules, file).some(
    ({ rule }) => rule === `${GENERATED_DIR}/${ruleName(GUIDELINE)}`,
  )

describe('what loads it', () => {
  it.each([
    '.agents/skills/wrapped/SKILL.md',
    '.agents/skills/wrapped/evals/evals.json',
    'scripts/skill-evals.mjs',
    'scripts/skill-evals-models.json',
  ])('editing %s loads it', (file) => {
    expect(built.problems).toEqual([])
    expect(loads(file)).toBe(true)
  })

  it.each([
    'docs/guidelines/security.md',
    'docs/roles/worker.md',
    'src/modules/events/README.md',
    'docs/knowledge/note-template.md',
  ])('editing %s does not load it', (file) => {
    expect(loads(file)).toBe(false)
  })
})

describe('nothing the old section said is lost', () => {
  it('links the three official sources', () => {
    for (const key of ['skills', 'skillsOverview', 'skillsBestPractices']) {
      expect(text, key).toContain(SOURCES[key])
    }
  })

  it('asks for reasons, allows a prohibition only for a hazard with its alternative, and wants evals', () => {
    expect(text).toMatch(/reason/i)
    expect(text).toMatch(/real hazard/)
    expect(text).toMatch(/alternative/)
    expect(text).toContain('evals/evals.json')
    expect(text).toContain('evals/trigger-evals.json')
    expect(text).toContain('npm run skill-evals')
    expect(text).toMatch(/may only\s+shrink/)
  })
})

describe('when evals run and what a run records', () => {
  it('keeps model-graded runs off every pull request', () => {
    expect(text).toMatch(/Every pull request:\*\* the structural check/)
    expect(text).toMatch(/It calls no model/)
    expect(text).toContain('npm run skill-evals -- due')
  })

  it('records tokens and the model of each run, and names where models are chosen', () => {
    expect(text).toContain('scripts/skill-evals-runs.jsonl')
    expect(text).toMatch(/the model it actually ran on, its token use/)
    expect(text).toContain('scripts/skill-evals-models.json')
    expect(text).toContain('process/agent-runs.md#model-selection')
    expect(text).toMatch(/adds no rule of its own/)
    expect(text).toMatch(/new tokens \(input, cache writes and output\)/)
    expect(text).toContain('benchmark_tokens_complete')
    expect(text).toMatch(/project's settings only/)
  })

  it('is within the limit, holds principles only, and its links resolve', () => {
    expect(withinRuleLimit(text)).toBe(true)
    expect(text, 'an issue or PR number').not.toMatch(/(^|[\s(])#\d+/m)
    for (const [, target] of text.matchAll(/\]\((?!https?:|#)([^)#\s]+)/g)) {
      expect(fs.existsSync(path.join(root, path.dirname(GUIDELINE), target)), target).toBe(true)
    }
  })
})
