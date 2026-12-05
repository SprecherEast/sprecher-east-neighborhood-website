/**
 * Proof for the model-graded runs of the skill evals (#1716): each run uses the skill's chosen
 * model, records its token use and model as one line of the run log, and a skill is due for a run
 * only when its files changed since its last recorded run.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { tempDir } from './skill-evals.testkit.mjs'

import { reachedModel } from './skill-evals-commands.mjs'
import {
  CLAUDE_SHIM,
  MODELS_FILE,
  appendRun,
  RUNS_FILE,
  dueSkills,
  findOnPath,
  lineFromBenchmark,
  newTokens,
  runExitCode,
  skillCreatorRunCommand,
  skillHash,
  timingTokens,
  triggerProject,
  usageFromStream,
} from './skill-evals-run.mjs'

const event = (value) => JSON.stringify(value)
const startEvent = (usage, model = 'claude-sonnet-x') =>
  event({ type: 'stream_event', event: { type: 'message_start', message: { model, usage } } })
const deltaEvent = (output) =>
  event({
    type: 'stream_event',
    event: { type: 'message_delta', usage: { output_tokens: output } },
  })

function scratchSkills(skills) {
  const root = tempDir('skill-evals-run-')
  for (const [name, body] of Object.entries(skills)) {
    fs.mkdirSync(path.join(root, '.agents/skills', name, 'evals'), { recursive: true })
    fs.writeFileSync(path.join(root, '.agents/skills', name, 'SKILL.md'), body)
  }
  fs.mkdirSync(path.join(root, path.dirname(RUNS_FILE)), { recursive: true })
  return root
}

describe('the token use of one claude -p call', () => {
  it('takes the totals from the result event when the call finished', () => {
    const stream = [
      event({ type: 'system', subtype: 'init', model: 'claude-sonnet-x' }),
      startEvent({ input_tokens: 5, output_tokens: 1 }),
      event({
        type: 'result',
        usage: {
          input_tokens: 10,
          output_tokens: 20,
          cache_read_input_tokens: 300,
          cache_creation_input_tokens: 40,
        },
      }),
    ].join('\n')
    expect(usageFromStream(stream)).toEqual({
      model: 'claude-sonnet-x',
      failed: false,
      input_tokens: 10,
      output_tokens: 20,
      cache_read_input_tokens: 300,
      cache_creation_input_tokens: 40,
    })
  })

  it('adds up the streamed messages when the call was stopped before its result', () => {
    const stream = [
      startEvent({ input_tokens: 7, output_tokens: 1, cache_read_input_tokens: 100 }),
      deltaEvent(4),
      deltaEvent(9),
      startEvent({ input_tokens: 3, output_tokens: 1, cache_creation_input_tokens: 2 }),
      'not json, a line cut off by the stop',
    ].join('\n')
    expect(usageFromStream(stream)).toEqual({
      model: 'claude-sonnet-x',
      failed: false,
      input_tokens: 10,
      output_tokens: 10,
      cache_read_input_tokens: 100,
      cache_creation_input_tokens: 2,
    })
  })

  it('counts nothing for an empty stream', () => {
    expect(usageFromStream('')).toEqual({
      model: undefined,
      failed: false,
      input_tokens: 0,
      output_tokens: 0,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    })
  })
})

describe('a run that never reached a model', () => {
  const signedOut = [
    startEvent({ input_tokens: 0, output_tokens: 0 }, '<synthetic>'),
    event({ type: 'result', is_error: true, usage: { input_tokens: 0, output_tokens: 0 } }),
  ].join('\n')

  it('names no model for a synthetic message and marks an error result', () => {
    const usage = usageFromStream(signedOut)
    expect(usage.model).toBeUndefined()
    expect(usage.failed).toBe(true)
  })

  it('is not a run: no calls, no real model or no new tokens', () => {
    expect(reachedModel({ calls: 30, models: [], tokens: 0 })).toBe(false)
    expect(reachedModel({ calls: 0, models: ['m'], tokens: 10 })).toBe(false)
    expect(reachedModel({ calls: 3, models: ['m'], tokens: 0 })).toBe(false)
    expect(reachedModel({ calls: 3, models: ['m'], tokens: 10 })).toBe(true)
  })

  it('counts new tokens only: input, cache writes and output, not cache reads', () => {
    const usage = {
      input_tokens: 1,
      cache_creation_input_tokens: 2,
      output_tokens: 3,
      cache_read_input_tokens: 1000,
    }
    expect(newTokens(usage)).toBe(6)
  })
})

describe('the claude shim', () => {
  it('replaces itself with the real claude and copies its output to the stream folder', () => {
    const dir = tempDir('skill-evals-shim-')
    const real = path.join(dir, 'real-claude')
    fs.writeFileSync(real, `#!/usr/bin/env bash\necho "{\\"args\\": \\"$*\\"}"\n`, { mode: 0o755 })
    const shim = path.join(dir, 'claude')
    fs.writeFileSync(shim, CLAUDE_SHIM, { mode: 0o755 })
    const streams = path.join(dir, 'streams')
    fs.mkdirSync(streams)
    const out = execFileSync(shim, ['-p', 'hi'], {
      encoding: 'utf8',
      env: { ...process.env, SKILL_EVALS_REAL_CLAUDE: real, SKILL_EVALS_STREAM_DIR: streams },
    })
    expect(out.trim()).toBe('{"args": "--setting-sources project -p hi"}')
    const copies = fs.readdirSync(streams)
    expect(copies).toHaveLength(1)
    expect(fs.readFileSync(path.join(streams, copies[0]), 'utf8').trim()).toBe(out.trim())
  })

  it('finds the real claude on the PATH, skipping folders without it', () => {
    const dir = tempDir('skill-evals-path-')
    fs.mkdirSync(path.join(dir, 'a'))
    fs.mkdirSync(path.join(dir, 'b'))
    fs.writeFileSync(path.join(dir, 'b', 'claude'), '#!/bin/sh\n', { mode: 0o755 })
    const found = findOnPath('claude', [path.join(dir, 'a'), path.join(dir, 'b')].join(':'))
    expect(found).toBe(path.join(dir, 'b', 'claude'))
    expect(findOnPath('claude', path.join(dir, 'a'))).toBeUndefined()
  })
})

describe('the skill-creator trigger run', () => {
  it('runs in a copy of the project with its entry files and every other skill, not the one tested', () => {
    const root = scratchSkills({ a: 'one', b: 'two' })
    fs.writeFileSync(path.join(root, 'AGENTS.md'), 'rules')
    fs.mkdirSync(path.join(root, '.claude/skills/b'), { recursive: true })
    fs.writeFileSync(path.join(root, '.claude/skills/b/SKILL.md'), 'pointer')
    const project = triggerProject(root, 'a', tempDir('proj-'))
    expect(fs.readFileSync(path.join(project, 'AGENTS.md'), 'utf8')).toBe('rules')
    expect(fs.existsSync(path.join(project, '.claude/skills/b/SKILL.md'))).toBe(true)
    expect(fs.existsSync(path.join(project, '.agents/skills/b/SKILL.md'))).toBe(true)
    expect(fs.existsSync(path.join(project, '.agents/skills/a'))).toBe(false)
  })

  it('starts run_eval in that project, imports it from skill-creator, on the given model', () => {
    const { cwd, env, args } = skillCreatorRunCommand({
      creatorDir: '/c/skill-creator',
      root: '/r',
      skill: 'wrapped',
      model: 'sonnet',
      project: '/tmp/project',
    })
    expect(cwd).toBe('/tmp/project')
    expect(env.PYTHONPATH).toBe('/c/skill-creator')
    expect(args).toEqual(
      expect.arrayContaining([
        '-m',
        'scripts.run_eval',
        '--eval-set',
        '/r/.agents/skills/wrapped/evals/trigger-evals.json',
        '--skill-path',
        '/r/.agents/skills/wrapped',
      ]),
    )
    expect(args.slice(args.indexOf('--model'), args.indexOf('--model') + 2)).toEqual([
      '--model',
      'sonnet',
    ])
  })
})

describe('the exit code of a run', () => {
  const results = (failed) => JSON.stringify({ summary: { total: 4, passed: 4 - failed, failed } })

  it('is 0 when the process succeeds and no case failed', () => {
    expect(runExitCode({ status: 0, stdout: results(0) })).toBe(0)
  })

  it('is 1 when a case failed even though the process exited 0', () => {
    expect(runExitCode({ status: 0, stdout: results(2) })).toBe(1)
  })

  it('is 1 when the process failed, or its output cannot be read', () => {
    expect(runExitCode({ status: 3, stdout: results(0) })).toBe(1)
    expect(runExitCode({ status: 0, stdout: 'not json' })).toBe(1)
    expect(runExitCode({ status: null, stdout: '' })).toBe(1)
  })
})

describe('a task-eval benchmark becomes one log line', () => {
  const benchmark = {
    metadata: { skill_name: 'wrapped', executor_model: 'claude-sonnet-x' },
    runs: [
      { configuration: 'with_skill', result: { passed: 5, total: 6, tokens: 3000 } },
      { configuration: 'with_skill', result: { passed: 6, total: 6, tokens: 3200 } },
      { configuration: 'without_skill', result: { passed: 2, total: 6, tokens: 2000 } },
    ],
  }

  it('records the timing.json totals as benchmark tokens, never as new tokens', () => {
    const line = lineFromBenchmark({
      skill: 'wrapped',
      benchmark,
      why: 'change',
      hash: 'h',
      timings: [3000, 3200, 2000],
    })
    expect(line).toMatchObject({
      skill: 'wrapped',
      kind: 'task',
      why: 'change',
      model: 'claude-sonnet-x',
      benchmark_tokens: 8200,
      benchmark_tokens_complete: true,
      passed: 11,
      total: 12,
      skill_hash: 'h',
    })
    expect(line.tokens).toBeUndefined()
    expect(Number.isNaN(Date.parse(line.at))).toBe(false)
  })

  it('says the figure is short when a run had no timing.json', () => {
    const line = lineFromBenchmark({ skill: 'wrapped', benchmark, why: 'change', timings: [3000] })
    expect(line).toMatchObject({ benchmark_tokens: 3000, benchmark_tokens_complete: false })
  })

  it('reads the total_tokens of every timing.json under the benchmark folder', () => {
    const dir = tempDir('skill-evals-bench-')
    fs.mkdirSync(path.join(dir, 'eval-1', 'run-1'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'eval-1', 'run-2'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'eval-1', 'run-1', 'timing.json'), '{"total_tokens": 40}')
    fs.writeFileSync(
      path.join(dir, 'eval-1', 'run-2', 'timing.json'),
      '{"total_duration_seconds": 3}',
    )
    expect(timingTokens(dir)).toEqual([40])
  })

  it('refuses a benchmark for another skill or without its model', () => {
    const other = { metadata: { skill_name: 'other', executor_model: 'm' }, runs: [] }
    expect(() => lineFromBenchmark({ skill: 'wrapped', benchmark: other, why: 'change' })).toThrow(
      /other/,
    )
    const noModel = { metadata: { skill_name: 'wrapped' }, runs: [] }
    expect(() =>
      lineFromBenchmark({ skill: 'wrapped', benchmark: noModel, why: 'change' }),
    ).toThrow(/executor_model/)
  })
})

describe('which skills are due for a model-graded run', () => {
  const log = (root, lines) =>
    fs.writeFileSync(path.join(root, RUNS_FILE), lines.map((l) => JSON.stringify(l)).join('\n'))
  const models = (root, entries) =>
    fs.writeFileSync(path.join(root, MODELS_FILE), JSON.stringify({ skills: entries }))
  const trigger = (root, name, alias = 'sonnet', result = { passed: 10, total: 10 }) => ({
    skill: name,
    kind: 'trigger',
    alias,
    ...result,
    skill_hash: skillHash(root, name),
  })
  const task = (root, name) => ({
    skill: name,
    kind: 'task',
    passed: 5,
    total: 6,
    skill_hash: skillHash(root, name),
  })
  const sonnet = { models: ['sonnet'], reason: 'x' }

  it('is every skill never run, and a skill whose files changed since its runs', () => {
    const root = scratchSkills({ a: 'one', b: 'two', c: 'three' })
    models(root, { a: sonnet, b: sonnet, c: sonnet })
    log(root, [trigger(root, 'a'), task(root, 'a'), trigger(root, 'b'), task(root, 'b')])
    fs.writeFileSync(path.join(root, '.agents/skills/b/SKILL.md'), 'two, changed')
    expect(dueSkills(root)).toEqual(['b', 'c'])
  })

  it('counts a change to the evals as a change to the skill', () => {
    const root = scratchSkills({ a: 'one' })
    models(root, { a: sonnet })
    log(root, [trigger(root, 'a'), task(root, 'a')])
    fs.writeFileSync(path.join(root, '.agents/skills/a/evals/evals.json'), '{}')
    expect(dueSkills(root)).toEqual(['a'])
  })

  it('keeps a skill due after a failed or empty trigger run, with no task run, or a model not run', () => {
    const root = scratchSkills({ a: 'one', b: 'two', c: 'three', d: 'four' })
    models(root, {
      a: sonnet,
      b: sonnet,
      c: sonnet,
      d: { models: ['sonnet', 'opus'], reason: 'x' },
    })
    log(root, [
      trigger(root, 'a', 'sonnet', { passed: 8, total: 10 }),
      task(root, 'a'),
      trigger(root, 'b', 'sonnet', { passed: 0, total: 0 }),
      task(root, 'b'),
      trigger(root, 'c'),
      trigger(root, 'd'),
      task(root, 'd'),
    ])
    expect(dueSkills(root)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('is nothing when every model has a passing run and a task run is on record', () => {
    const root = scratchSkills({ a: 'one' })
    models(root, { a: { models: ['sonnet', 'opus'], reason: 'x' } })
    log(root, [trigger(root, 'a'), trigger(root, 'a', 'opus'), task(root, 'a')])
    expect(dueSkills(root)).toEqual([])
  })
})

describe('the fingerprint of a skill', () => {
  it('is the same with Windows line endings', () => {
    const root = scratchSkills({ a: 'line one\nline two\n' })
    const before = skillHash(root, 'a')
    fs.writeFileSync(path.join(root, '.agents/skills/a/SKILL.md'), 'line one\r\nline two\r\n')
    expect(skillHash(root, 'a')).toBe(before)
  })
})

describe('appending to the run log', () => {
  it('adds one line per run, and starts a new line after one left open', () => {
    const root = scratchSkills({})
    appendRun(root, { n: 1 })
    fs.appendFileSync(path.join(root, RUNS_FILE), '{"n": 2}')
    appendRun(root, { n: 3 })
    const lines = fs.readFileSync(path.join(root, RUNS_FILE), 'utf8').trim().split('\n')
    expect(lines.map((line) => JSON.parse(line).n)).toEqual([1, 2, 3])
  })
})

describe('the reason a run is recorded with', () => {
  it('refuses an unknown or missing --why before running or recording anything', async () => {
    const { recordCommand, runCommand } = await import('./skill-evals-commands.mjs')
    const root = scratchSkills({ a: 'one' })
    const lines = []
    const out = (line) => lines.push(line)
    expect(runCommand(['node', 'x', 'run', 'a', '--why', 'every-pr'], root, out)).toBe(2)
    expect(
      recordCommand(
        ['node', 'x', 'record', 'a', path.join(root, '.agents/skills/a/SKILL.md'), '--why'],
        root,
        out,
      ),
    ).toBe(2)
    expect(fs.existsSync(path.join(root, RUNS_FILE))).toBe(false)
  })
})

describe('a whole trigger run, with a stub claude and a stub skill-creator', () => {
  /** A fake claude that prints one streamed message, or a signed-out synthetic one. */
  function stubs(signedIn) {
    const dir = tempDir('skill-evals-stub-')
    const model = signedIn ? 'claude-sonnet-x' : '<synthetic>'
    const tokens = signedIn ? 7 : 0
    const line = JSON.stringify({
      type: 'stream_event',
      event: {
        type: 'message_start',
        message: { model, usage: { input_tokens: tokens, output_tokens: 1 } },
      },
    })
    fs.mkdirSync(path.join(dir, 'bin'))
    fs.writeFileSync(path.join(dir, 'bin', 'claude'), `#!/usr/bin/env bash\necho '${line}'\n`, {
      mode: 0o755,
    })
    fs.mkdirSync(path.join(dir, 'creator', 'scripts'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'creator', 'scripts', '__init__.py'), '')
    fs.writeFileSync(
      path.join(dir, 'creator', 'scripts', 'run_eval.py'),
      [
        'import json, os, subprocess',
        "assert os.path.exists('AGENTS.md'), 'not run in the project copy'",
        "subprocess.run(['claude', '-p', 'q'], check=True, stdout=subprocess.DEVNULL)",
        "print(json.dumps({'summary': {'total': 2, 'passed': 2, 'failed': 0}}))",
      ].join('\n'),
    )
    return dir
  }

  function run(signedIn) {
    const root = scratchSkills({ a: 'one', b: 'two' })
    fs.writeFileSync(path.join(root, 'AGENTS.md'), 'rules')
    fs.writeFileSync(path.join(root, '.agents/skills/a/evals/trigger-evals.json'), '[]')
    fs.writeFileSync(
      path.join(root, MODELS_FILE),
      JSON.stringify({ skills: { a: { models: ['sonnet', 'opus'], reason: 'x' } } }),
    )
    const dir = stubs(signedIn)
    const saved = { PATH: process.env.PATH, SKILL_CREATOR_DIR: process.env.SKILL_CREATOR_DIR }
    process.env.PATH = `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}`
    process.env.SKILL_CREATOR_DIR = path.join(dir, 'creator')
    const lines = []
    try {
      return { root, lines, code: runCommandFor(root, lines) }
    } finally {
      Object.assign(process.env, saved)
      if (saved.SKILL_CREATOR_DIR === undefined) delete process.env.SKILL_CREATOR_DIR
    }
  }
  let runCommandFor

  it('logs one line per model, with its new tokens and the model it ran on', async () => {
    const { runCommand } = await import('./skill-evals-commands.mjs')
    runCommandFor = (root, lines) =>
      runCommand(['node', 'x', 'run', 'a'], root, (line) => lines.push(line))
    const { root, code } = run(true)
    expect(code).toBe(0)
    const logged = fs
      .readFileSync(path.join(root, RUNS_FILE), 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    expect(logged.map((l) => l.alias)).toEqual(['sonnet', 'opus'])
    expect(logged[0]).toMatchObject({ model: 'claude-sonnet-x', tokens: 8, passed: 2, total: 2 })
  }, 20000)

  it('records nothing and exits 2 when claude is not signed in', async () => {
    const { runCommand } = await import('./skill-evals-commands.mjs')
    runCommandFor = (root, lines) =>
      runCommand(['node', 'x', 'run', 'a'], root, (line) => lines.push(line))
    const { root, code, lines } = run(false)
    expect(code).toBe(2)
    expect(fs.existsSync(path.join(root, RUNS_FILE))).toBe(false)
    expect(lines.join('\n')).toMatch(/is claude signed in/)
  }, 20000)
})
