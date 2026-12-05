/**
 * Proof for the checks on what the skill eval runs record (#1716): every skill has a model chosen
 * for its runs, with the reason, and every line of the run log is well formed.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { tempDir } from './skill-evals.testkit.mjs'

import { modelProblems, runLogProblems } from './skill-evals-records.mjs'
import { MODELS_FILE, RUNS_FILE } from './skill-evals-run.mjs'

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const goodModel = { models: ['sonnet'], reason: 'The worker runs it on Sonnet.' }

/** A scratch repository holding only a model file. */
function scratch(models) {
  const root = tempDir('skill-evals-records-')
  fs.mkdirSync(path.join(root, path.dirname(MODELS_FILE)), { recursive: true })
  fs.writeFileSync(path.join(root, MODELS_FILE), JSON.stringify(models))
  return root
}

describe('every skill has a model chosen for its runs', () => {
  it('passes the models and a reason for every skill, more than one model included', () => {
    const both = { models: ['sonnet', 'opus'], reason: 'Runs on both.' }
    expect(modelProblems(scratch({ skills: { a: goodModel, b: both } }), ['a', 'b'])).toEqual([])
  })

  it('fails a skill with no entry', () => {
    expect(modelProblems(scratch({ skills: {} }), ['a']).join()).toMatch(/a has no model/)
  })

  it.each(['null', '[]', '{"skills": []}', '{'])('fails a model file holding %s', (raw) => {
    const root = scratch({})
    fs.writeFileSync(path.join(root, MODELS_FILE), raw)
    expect(modelProblems(root, ['a']).join()).toMatch(/skill-evals-models\.json/)
  })

  it.each([
    ['an unknown model', { models: ['gpt'], reason: 'x' }, /haiku, sonnet or opus/],
    ['a version instead of an alias', { models: ['claude-sonnet-4-5'], reason: 'x' }, /haiku/],
    ['a single model instead of the list', { model: 'sonnet', reason: 'x' }, /needs models/],
    ['an empty list', { models: [], reason: 'x' }, /needs models/],
    ['no reason', { models: ['sonnet'], reason: ' ' }, /reason/],
  ])('fails %s', (_, entry, message) => {
    expect(modelProblems(scratch({ skills: { a: entry } }), ['a']).join()).toMatch(message)
  })

  it('fails an entry for a skill that does not exist', () => {
    const root = scratch({ skills: { a: goodModel, gone: goodModel } })
    expect(modelProblems(root, ['a']).join()).toMatch(/gone, which is not a skill/)
  })
})

describe('the models follow who runs each skill', () => {
  /** A scratch repository with agents, a role guide and skills that name each other. */
  function withAgents(entries) {
    const root = scratch({ skills: entries })
    const write = (file, text) => {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      fs.writeFileSync(path.join(root, file), text)
    }
    write('.claude/agents/boss.md', '---\nname: boss\nmodel: opus\n---\nFollow the `lead` skill.')
    write(
      '.claude/agents/helper.md',
      '---\nname: helper\nmodel: sonnet\n---\nRead docs/roles/helper.md.',
    )
    write('docs/roles/helper.md', 'Run [`ship`](../../.agents/skills/ship/SKILL.md).')
    write(
      '.claude/agents/qa.md',
      '---\nname: qa-reviewer\nmodel: sonnet\n---\nRead docs/roles/qa.md.',
    )
    write('docs/roles/qa.md', 'Check with the `audit` skill.')
    write(
      '.claude/rules/claude-code-setup.md',
      'Start the reviewer on `opus` at `high` for security.',
    )
    write('.agents/skills/lead/SKILL.md', 'Then [`track`](../track/SKILL.md) the work.')
    write('.agents/skills/track/SKILL.md', 'See [`deep`](../deep/SKILL.md).')
    return root
  }
  const names = ['lead', 'track', 'ship', 'deep', 'audit']
  const on = (models) => ({ models, reason: 'x' })

  it('passes when each skill lists the model of every agent that runs it', () => {
    const root = withAgents({
      lead: on(['opus']),
      track: on(['opus']),
      ship: on(['sonnet']),
      deep: on(['sonnet']),
      audit: on(['sonnet', 'opus']),
      audit: on(['sonnet', 'opus']),
    })
    expect(modelProblems(root, names)).toEqual([])
  })

  it('fails a skill an agent on another model reaches through its own skill', () => {
    const root = withAgents({
      lead: on(['opus']),
      track: on(['sonnet']),
      ship: on(['sonnet']),
      deep: on(['sonnet']),
      audit: on(['sonnet', 'opus']),
    })
    expect(modelProblems(root, names).join()).toMatch(/track is also run on opus \(by boss/)
  })

  it('fails a skill a role guide sends an agent to', () => {
    const root = withAgents({
      lead: on(['opus']),
      track: on(['opus']),
      ship: on(['opus']),
      deep: on(['sonnet']),
      audit: on(['sonnet', 'opus']),
    })
    expect(modelProblems(root, names).join()).toMatch(/ship is also run on sonnet \(by helper/)
  })

  it('fails a skill the reviewer reaches without the strongest tier the adapter names', () => {
    const root = withAgents({
      lead: on(['opus']),
      track: on(['opus']),
      ship: on(['sonnet']),
      deep: on(['sonnet']),
      audit: on(['sonnet']),
    })
    expect(modelProblems(root, names).join()).toMatch(/audit is also run on opus \(by qa-reviewer/)
  })

  it('reads the reviewer tier from the adapter, and fails when its line is missing', () => {
    const root = withAgents({
      lead: on(['opus']),
      track: on(['opus']),
      ship: on(['sonnet']),
      deep: on(['sonnet']),
      audit: on(['sonnet', 'haiku']),
    })
    const adapter = path.join(root, '.claude/rules/claude-code-setup.md')
    fs.writeFileSync(adapter, 'Start the reviewer on `haiku` at `high`.')
    expect(modelProblems(root, names)).toEqual([])
    fs.writeFileSync(adapter, 'nothing here')
    expect(modelProblems(root, names).join()).toMatch(/no "Start the reviewer on/)
  })

  it('holds for the real agents and skills', () => {
    const skills = fs.readdirSync(path.join(repo, '.agents/skills'))
    expect(modelProblems(repo, skills)).toEqual([])
  })
})

describe('the run log', () => {
  const good = {
    at: '2026-12-05T09:00:00Z',
    skill: 'a',
    kind: 'trigger',
    why: 'change',
    model: 'claude-sonnet-x',
    tokens: 1200,
    passed: 9,
    total: 10,
    skill_hash: 'abc',
  }

  const task = {
    ...good,
    kind: 'task',
    tokens: undefined,
    benchmark_tokens: 8200,
    benchmark_tokens_complete: false,
  }

  it('accepts a task line with benchmark tokens and no new-token figure', () => {
    expect(runLogProblems(JSON.stringify(task))).toEqual([])
  })

  it('fails a task line without its benchmark figure or its completeness flag', () => {
    expect(runLogProblems(JSON.stringify({ ...task, benchmark_tokens: undefined }))).toHaveLength(1)
    expect(
      runLogProblems(JSON.stringify({ ...task, benchmark_tokens_complete: 'yes' })),
    ).toHaveLength(1)
  })

  it('fails a task line that carries tokens, which record never writes', () => {
    expect(runLogProblems(JSON.stringify({ ...task, tokens: 100 })).join()).toMatch(/no tokens/)
  })

  it('accepts well-formed lines and an empty log', () => {
    expect(runLogProblems([JSON.stringify(good), ''].join('\n'))).toEqual([])
    expect(runLogProblems('')).toEqual([])
  })

  it.each([
    ['not JSON', '{'],
    ['an unknown kind', JSON.stringify({ ...good, kind: 'vibes' })],
    ['an unknown reason to run', JSON.stringify({ ...good, why: 'every-pr' })],
    ['no model', JSON.stringify({ ...good, model: '' })],
    ['negative tokens', JSON.stringify({ ...good, tokens: -1 })],
    ['more passes than cases', JSON.stringify({ ...good, passed: 11 })],
    ['a bad time', JSON.stringify({ ...good, at: 'yesterday' })],
    ['no fingerprint', JSON.stringify({ ...good, skill_hash: '' })],
  ])('fails a line with %s, naming the line', (_, line) => {
    const found = runLogProblems(line)
    expect(found).toHaveLength(1)
    expect(found[0]).toContain('line 1')
  })

  it('holds for the real repository', () => {
    expect(runLogProblems(fs.readFileSync(path.join(repo, RUNS_FILE), 'utf8'))).toEqual([])
  })
})
