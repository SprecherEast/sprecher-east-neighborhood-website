/**
 * Load-trigger test for the process rules (#1590, part of #1553): reading the filing checklist or a
 * template for an issue or a pull request loads only what a filer needs, and every other process
 * file still loads the process rules that govern it.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { loadedFor } from './agent-context.mjs'
import { GENERATED_DIR, buildRules, ruleName } from './agent-context-rules.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const built = buildRules(root)
const ruleFor = (file) => `${GENERATED_DIR}/${ruleName(file)}`
const PROCESS_RULES = [
  'docs/process/project-management.md',
  'docs/process/planning-model.md',
  'docs/process/grooming-playbook.md',
  'docs/process/waits-for-owner.md',
].map(ruleFor)
const loaded = (file) => loadedFor(built.rules, file)
const processRulesFor = (file) =>
  loaded(file)
    .map(({ rule }) => rule)
    .filter((rule) => PROCESS_RULES.includes(rule))

/** What a filer opens: the checklist and the forms it points to. */
const FILING = [
  'docs/process/filing-checklist.md',
  '.github/pull_request_template.md',
  '.github/ISSUE_TEMPLATE/bug.yml',
]
/** A filer needs the checklist, the guard rails and little else, far under a process doc's size. */
const FILING_TOKENS = 4000

describe('filing an issue or a pull request', () => {
  it.each(FILING)('%s loads the filing checklist and none of the planning rules', (file) => {
    expect(loaded(file).map(({ rule }) => rule)).toContain(
      ruleFor('docs/process/filing-checklist.md'),
    )
    expect(processRulesFor(file)).toEqual([])
  })

  it.each(FILING)('%s loads under the size a filer needs', (file) => {
    const tokens = loaded(file).reduce((sum, { tokens: count }) => sum + count, 0)
    expect(tokens).toBeLessThan(FILING_TOKENS)
  })
})

describe('the files that change how work is done still load the process rules', () => {
  const tracked = execFileSync('git', ['ls-files', 'docs/process'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((file) => file.endsWith('.md') && !file.endsWith('filing-checklist.md'))

  it.each(tracked)('%s loads at least one process rule', (file) => {
    expect(processRulesFor(file).length).toBeGreaterThan(0)
  })

  it.each([
    ['docs/process/waits-for-owner.md', 'docs/process/waits-for-owner.md'],
    ['docs/process/planning-model.md', 'docs/process/planning-model.md'],
    ['docs/process/grooming-playbook.md', 'docs/process/grooming-playbook.md'],
    ['.github/label-policy.json', 'docs/process/project-management.md'],
    ['.agents/skills/change-workflow/SKILL.md', 'docs/process/project-management.md'],
    ['.agents/skills/project-tracking/SKILL.md', 'docs/process/planning-model.md'],
    ['.agents/skills/chief-of-staff/SKILL.md', 'docs/process/grooming-playbook.md'],
    ['docs/product/vision.md', 'docs/process/waits-for-owner.md'],
  ])('%s loads %s', (file, rule) => {
    expect(loaded(file).map(({ rule: name }) => name)).toContain(ruleFor(rule))
  })
})

describe('the pr-review skill works from a diff alone', () => {
  const skill = fs.readFileSync(path.join(root, '.agents/skills/pr-review/SKILL.md'), 'utf8')

  it('has a REST form for each GraphQL command it uses', () => {
    for (const rest of [
      '/pulls/<number>',
      '/pulls/<number>/files',
      '/issues/<linked-issue-number>',
    ]) {
      expect(skill).toContain(`gh api repos/{owner}/{repo}${rest}`)
    }
    expect(skill).toContain('/check-runs')
  })

  it('tells the reviewer to look up the references for each changed path', () => {
    expect(skill).toContain('npm run agent-context -- --for <file>')
    expect(skill).toContain('docs/guidelines/README.md')
  })

  it.each(['access', 'dependencies', 'server', 'previews', 'agents'])(
    'names the security topic file %s, and it exists',
    (topic) => {
      const file = `docs/guidelines/security-${topic}.md`
      expect(skill).toContain(`../../../${file}`)
      expect(fs.existsSync(path.join(root, file))).toBe(true)
    },
  )
})
