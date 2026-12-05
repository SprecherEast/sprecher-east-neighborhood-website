/**
 * Proof for the skill evals check (#1715, #1716): every skill under `.agents/skills/` carries evals
 * in the skill-creator formats, except the skills on a baseline that may only shrink, and has a
 * model chosen for its runs with the reason; every line of the run log is well formed.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  BASELINE_FILE,
  MODELS_FILE,
  baselineGrowth,
  evalProblems,
  main,
  skillNames,
} from './skill-evals.mjs'

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

const goodEvals = (name) => ({
  skill_name: name,
  evals: [
    {
      id: 1,
      prompt: 'Do the thing for me',
      expected_output: 'The thing is done',
      files: [],
      expectations: ['The output names the thing'],
    },
  ],
})
const goodTriggers = [
  { query: 'do the thing', should_trigger: true },
  { query: 'something that only sounds similar', should_trigger: false },
]

const goodModel = { models: ['sonnet'], reason: 'The worker runs it on Sonnet.' }

/**
 * A scratch repository with the given skills, each with files under `evals/` and a model entry
 * (pass `models` to write another model file).
 */
function scratch(skills, baseline = [], models) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-evals-'))
  for (const [name, files] of Object.entries(skills)) {
    const dir = path.join(root, '.agents/skills', name)
    fs.mkdirSync(path.join(dir, 'evals'), { recursive: true })
    fs.writeFileSync(
      path.join(dir, 'SKILL.md'),
      `---\nname: ${name}\ndescription: x\n---\n# ${name}\n`,
    )
    for (const [file, content] of Object.entries(files)) {
      fs.writeFileSync(path.join(dir, 'evals', file), JSON.stringify(content))
    }
  }
  fs.mkdirSync(path.join(root, path.dirname(BASELINE_FILE)), { recursive: true })
  fs.writeFileSync(path.join(root, BASELINE_FILE), JSON.stringify({ skills: baseline }))
  const entries = Object.fromEntries(Object.keys(skills).map((name) => [name, goodModel]))
  fs.writeFileSync(path.join(root, MODELS_FILE), JSON.stringify(models ?? { skills: entries }))
  return root
}

const full = (name) => ({ 'evals.json': goodEvals(name), 'trigger-evals.json': goodTriggers })

describe('the check', () => {
  it('passes when every skill has evals', () => {
    expect(evalProblems(scratch({ a: full('a'), b: full('b') }))).toEqual([])
  })

  it('fails a skill with no evals that is not on the baseline', () => {
    const problems = evalProblems(scratch({ a: full('a'), b: {} }))
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('b')
    expect(problems[0]).toContain('evals/evals.json')
  })

  it('passes a skill with no evals while it is on the baseline', () => {
    expect(evalProblems(scratch({ b: {} }, ['b']))).toEqual([])
  })

  it('fails a baseline entry that now has evals, so the baseline shrinks', () => {
    const problems = evalProblems(scratch({ a: full('a') }, ['a']))
    expect(problems.join()).toMatch(/remove a from the baseline/i)
  })

  it('fails a baseline entry for a skill that no longer exists', () => {
    const problems = evalProblems(scratch({ a: full('a') }, ['gone']))
    expect(problems.join()).toMatch(/gone/)
  })

  it('fails evals that name another skill', () => {
    const files = { ...full('a'), 'evals.json': goodEvals('other') }
    expect(evalProblems(scratch({ a: files })).join()).toMatch(/skill_name/)
  })

  it.each([
    ['no evals', (e) => ({ ...e, evals: [] }), /at least one/],
    ['a missing prompt', (e) => ({ ...e, evals: [{ ...e.evals[0], prompt: '' }] }), /prompt/],
    [
      'a missing expected_output',
      (e) => ({ ...e, evals: [{ ...e.evals[0], expected_output: undefined }] }),
      /expected_output/,
    ],
    [
      'no expectations, so nothing says how it is checked',
      (e) => ({ ...e, evals: [{ ...e.evals[0], expectations: [] }] }),
      /expectations/,
    ],
    ['a repeated id', (e) => ({ ...e, evals: [e.evals[0], { ...e.evals[0] }] }), /unique/],
  ])('fails %s', (_, change, message) => {
    const files = { ...full('a'), 'evals.json': change(goodEvals('a')) }
    expect(evalProblems(scratch({ a: files })).join()).toMatch(message)
  })

  it.each([
    ['no near-miss', [{ query: 'q', should_trigger: true }], /should_trigger: false/],
    ['no case that should fire', [{ query: 'q', should_trigger: false }], /should_trigger: true/],
    ['a malformed entry', [{ query: 'q' }, ...goodTriggers], /should_trigger/],
  ])('fails a trigger set with %s', (_, triggers, message) => {
    const files = { ...full('a'), 'trigger-evals.json': triggers }
    expect(evalProblems(scratch({ a: files })).join()).toMatch(message)
  })

  it('fails a skill that has evals.json but no trigger set', () => {
    const files = { 'evals.json': goodEvals('a') }
    expect(evalProblems(scratch({ a: files })).join()).toMatch(/trigger-evals\.json/)
  })

  it('fails invalid JSON with the file name', () => {
    const root = scratch({ a: full('a') })
    fs.writeFileSync(path.join(root, '.agents/skills/a/evals/evals.json'), '{')
    expect(evalProblems(root).join()).toMatch(/evals\.json.*JSON/)
  })
})

describe('the baseline may only shrink', () => {
  it('reports a name that is not in the earlier baseline', () => {
    expect(baselineGrowth(['a', 'b'], ['a'])).toEqual(['b'])
  })

  it('accepts the same or a smaller baseline', () => {
    expect(baselineGrowth(['a'], ['a', 'b'])).toEqual([])
    expect(baselineGrowth([], ['a'])).toEqual([])
  })
})

describe('the real repository', () => {
  it('passes its own check', () => {
    expect(evalProblems(repo)).toEqual([])
  })

  it('records every skill without evals on a sorted baseline', () => {
    const { skills } = JSON.parse(fs.readFileSync(path.join(repo, BASELINE_FILE), 'utf8'))
    expect(skills).toEqual([...skills].sort())
    for (const name of skills) expect(skillNames(repo)).toContain(name)
  })
})

describe('a JSON root that is not an object or a list cannot pass the gate', () => {
  it.each(['null', 'false', '0', '""'])('fails evals.json holding %s', (raw) => {
    const root = scratch({ a: full('a') })
    fs.writeFileSync(path.join(root, '.agents/skills/a/evals/evals.json'), raw)
    expect(evalProblems(root).join()).toMatch(/evals\.json.*object/)
  })

  it.each(['null', 'false', '0', '""'])('fails trigger-evals.json holding %s', (raw) => {
    const root = scratch({ a: full('a') })
    fs.writeFileSync(path.join(root, '.agents/skills/a/evals/trigger-evals.json'), raw)
    expect(evalProblems(root).join()).toMatch(/trigger-evals\.json.*list/)
  })
})

describe('--against', () => {
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' })
  const repoWith = (baseline) => {
    const root = scratch({ a: full('a'), b: {} }, baseline)
    git(root, 'init', '-q')
    git(
      root,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      'empty',
    )
    return root
  }
  const silently = (fn) => {
    const write = process.stdout.write
    process.stdout.write = () => true
    try {
      return fn()
    } finally {
      process.stdout.write = write
    }
  }

  it('fails loudly when the ref cannot be resolved', () => {
    const root = repoWith(['b'])
    expect(silently(() => main(['node', 'x', '--against', 'no-such-ref'], root))).toBe(1)
  })

  it('fails when --against has no ref after it', () => {
    const root = repoWith(['b'])
    expect(silently(() => main(['node', 'x', '--against'], root))).toBe(1)
  })

  it('keeps the bootstrap for a valid ref that predates the baseline file', () => {
    const root = repoWith(['b'])
    expect(silently(() => main(['node', 'x', '--against', 'HEAD'], root))).toBe(0)
  })

  it('fails a baseline that grew since a valid ref', () => {
    const root = repoWith(['b'])
    git(root, 'add', '-A')
    git(root, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'base')
    fs.writeFileSync(path.join(root, BASELINE_FILE), JSON.stringify({ skills: [] }))
    fs.mkdirSync(path.join(root, '.agents/skills/c'), { recursive: true })
    fs.writeFileSync(path.join(root, '.agents/skills/c/SKILL.md'), '---\nname: c\n---\n')
    fs.writeFileSync(path.join(root, BASELINE_FILE), JSON.stringify({ skills: ['b', 'c'] }))
    expect(silently(() => main(['node', 'x', '--against', 'HEAD'], root))).toBe(1)
  })
})

describe('carry-overs from the review of the standard', () => {
  it('reports a null entry in evals[] instead of throwing', () => {
    const evals = goodEvals('a')
    const files = { ...full('a'), 'evals.json': { ...evals, evals: [null, ...evals.evals] } }
    expect(evalProblems(scratch({ a: files })).join()).toMatch(/eval 1: must be an object/)
  })

  it.each(['null', '[]', '{"skills": "a"}', '{'])('reports a baseline holding %s', (raw) => {
    const root = scratch({ a: full('a') })
    fs.writeFileSync(path.join(root, BASELINE_FILE), raw)
    expect(evalProblems(root).join()).toMatch(/skill-evals-baseline\.json/)
  })

  it('says plainly that --against was given no ref', () => {
    const root = scratch({ a: full('a') })
    const lines = []
    const write = process.stdout.write
    process.stdout.write = (line) => lines.push(line) && true
    try {
      main(['node', 'x', '--against'], root)
    } finally {
      process.stdout.write = write
    }
    expect(lines.join('')).toContain('--against needs a git ref after it')
    expect(lines.join('')).not.toMatch(/none was given does not/)
  })
})
