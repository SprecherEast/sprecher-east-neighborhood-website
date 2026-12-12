/**
 * The checks on what the skill eval runs record (#1716): every skill names the models its runs use,
 * with the reason, and every line of the run log is well formed, so the cost of each run and
 * the model it ran on stay readable over time.
 */
import fs from 'node:fs'
import path from 'node:path'

import { MODELS_FILE, RUNS_FILE, SKILLS_DIR } from './skill-evals-run.mjs'

export const MODELS = ['haiku', 'sonnet', 'opus']
export const RUN_KINDS = ['trigger', 'task']
export const RUN_REASONS = ['change', 'weekly']

export const isText = (value) => typeof value === 'string' && value.trim() !== ''

function readObject(file, label, shape, problems) {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) return value
  } catch (error) {
    problems.push(`${label} is not valid JSON: ${error.message}`)
    return undefined
  }
  problems.push(`${label} must hold ${shape}`)
  return undefined
}

const AGENTS_DIR = '.claude/agents'

const ADAPTER_FILE = '.claude/rules/claude-code-setup.md'

/** The agents that also run on the strongest tier, for the paths the review rules name. */
export const STRONGER_TIER_AGENTS = ['qa-reviewer']

/** The alias the adapter starts the reviewer on for those paths: its one definition. */
export const strongerTier = (root) =>
  /Start the reviewer on `(\w+)`/.exec(readText(path.join(root, ADAPTER_FILE)))?.[1]

function readText(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
}

/** The skills a text names: a path (skills/name/), a code span (`name`) or "the name skill". */
const skillsNamed = (text, names) =>
  names.filter((name) =>
    new RegExp(`(?:skills/|\`)${name}(?:/|[\`#])|\\b${name} skill\\b`).test(text),
  )

/**
 * The models each skill is known to run on, read from the agent files: an agent's own `model:` is
 * the tier for the skills its file and its role guide name, and for the skills those skills hand
 * it to in the skill its file names (the skill that is its job, such as `pr-review`).
 */
export function runnersOf(root, names) {
  const dir = path.join(root, AGENTS_DIR)
  const runners = new Map()
  if (!fs.existsSync(dir)) return runners
  const stronger = strongerTier(root)
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
    const agent = readText(path.join(dir, file))
    const front = agent.split('---')[1] ?? ''
    const name = /^name:\s*(\S+)/m.exec(front)?.[1]
    const model = /^model:\s*(\S+)/m.exec(front)?.[1]
    if (!name || !model) continue
    const guide = /docs\/roles\/[\w-]+\.md/.exec(agent)?.[0]
    const named = skillsNamed(agent, names)
    const direct = new Set([
      ...named,
      ...skillsNamed(readText(path.join(root, guide ?? '-')), names),
    ])
    for (const skill of named) {
      const text = readText(path.join(root, SKILLS_DIR, skill, 'SKILL.md'))
      for (const other of skillsNamed(text, names)) direct.add(other)
    }
    for (const skill of direct) {
      const models = runners.get(skill) ?? new Map()
      for (const tier of [model, STRONGER_TIER_AGENTS.includes(name) ? stronger : undefined].filter(
        Boolean,
      )) {
        models.set(tier, [...(models.get(tier) ?? []), name])
      }
      runners.set(skill, models)
    }
  }
  return runners
}

/** Every skill names each model alias that runs it here, which its evals run on, with the reason. */
export function modelProblems(root, names) {
  const file = path.join(root, MODELS_FILE)
  if (!fs.existsSync(file)) return [`${MODELS_FILE} is missing: name the models for each skill`]
  const problems = []
  const shape = 'an object whose skills maps each skill to the models that run it'
  const value = readObject(file, MODELS_FILE, shape, problems)
  if (!value) return problems
  const entries = value.skills
  if (entries === null || typeof entries !== 'object' || Array.isArray(entries)) {
    return [`${MODELS_FILE} must hold ${shape}`]
  }
  for (const name of Object.keys(entries)) {
    if (!names.includes(name)) problems.push(`${MODELS_FILE} lists ${name}, which is not a skill`)
  }
  for (const name of names) {
    const entry = entries[name]
    if (!entry) {
      problems.push(`${name} has no model in ${MODELS_FILE}: name the models that run it`)
      continue
    }
    const models = entry.models
    if (!Array.isArray(models) || models.length === 0 || !models.every((m) => MODELS.includes(m))) {
      problems.push(
        `${MODELS_FILE}: ${name} needs models, every model alias that runs it (haiku, sonnet or opus)`,
      )
    }
    if (!isText(entry.reason)) {
      problems.push(`${MODELS_FILE}: ${name} needs a reason for its model`)
    }
  }
  if (fs.existsSync(path.join(root, AGENTS_DIR)) && !strongerTier(root)) {
    problems.push(
      `${ADAPTER_FILE} has no "Start the reviewer on \`<model>\`" line: the check reads the reviewer's stronger tier from it`,
    )
  }
  for (const [skill, tiers] of runnersOf(root, names)) {
    const listed = entries[skill]?.models
    if (!Array.isArray(listed)) continue
    for (const [tier, agents] of tiers) {
      if (!listed.includes(tier)) {
        problems.push(
          `${MODELS_FILE}: ${skill} is also run on ${tier} (by ${[...new Set(agents)].join(', ')}, from ${AGENTS_DIR}): add ${tier}`,
        )
      }
    }
  }
  return problems
}

/** What is wrong with the lines of the run log, each named by its line number. */
export function runLogProblems(text) {
  const problems = []
  const isCount = (n) => Number.isInteger(n) && n >= 0
  for (const [index, line] of text.split('\n').entries()) {
    if (!line.trim()) continue
    const at = `${RUNS_FILE} line ${index + 1}`
    let run
    try {
      run = JSON.parse(line)
    } catch {
      problems.push(`${at}: not valid JSON`)
      continue
    }
    const wrong = [
      [Number.isNaN(Date.parse(run?.at)), 'at must be a time'],
      [!isText(run?.skill), 'skill must be named'],
      [!RUN_KINDS.includes(run?.kind), `kind must be ${RUN_KINDS.join(' or ')}`],
      [!RUN_REASONS.includes(run?.why), `why must be ${RUN_REASONS.join(' or ')}`],
      [!isText(run?.model), 'model must name the model it ran on'],
      [run?.kind === 'trigger' && !isCount(run?.tokens), 'tokens must be a count of new tokens'],
      [run?.tokens !== undefined && !isCount(run.tokens), 'tokens must be a count of new tokens'],
      [
        run?.kind === 'task' && run?.tokens !== undefined,
        'a task line has no tokens: its figure is benchmark_tokens',
      ],
      [
        run?.kind === 'task' &&
          (!isCount(run?.benchmark_tokens) || typeof run?.benchmark_tokens_complete !== 'boolean'),
        'a task line needs benchmark_tokens and benchmark_tokens_complete',
      ],
      [!isText(run?.skill_hash), 'skill_hash must hold the fingerprint of the files it ran on'],
      [
        !isCount(run?.total) || !isCount(run?.passed) || run.passed > run.total,
        'passed must be within total',
      ],
    ].find(([bad]) => bad)
    if (wrong) problems.push(`${at}: ${wrong[1]}`)
  }
  return problems
}
