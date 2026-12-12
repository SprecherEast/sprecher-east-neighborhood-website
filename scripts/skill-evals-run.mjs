/**
 * The model-graded runs of the skill evals (#1716). They cost tokens, so they run only when a
 * skill's files changed and in the weekly review, never on every pull request (the cheap
 * structural check in `skill-evals.mjs` does that). Each run uses the model chosen for the skill in
 * `scripts/skill-evals-models.json` and appends one line to the run log with its token use and the
 * model it ran on, so the cost is visible over time.
 *
 * - Trigger runs go through the skill-creator's `run_eval`, which starts `claude -p` once per
 *   query and run. A small shim on the PATH copies each call's stream to a scratch folder, and the
 *   token use is read from it; `run_eval` itself reports none.
 * - Task runs (with and without the skill) follow the skill-creator SKILL.md; their
 *   `benchmark.json` is turned into a log line by `record`.
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const SKILLS_DIR = '.agents/skills'
export const TRIGGERS_FILE = 'evals/trigger-evals.json'
export const RUNS_FILE = 'scripts/skill-evals-runs.jsonl'
export const MODELS_FILE = 'scripts/skill-evals-models.json'

/**
 * Replaces itself with the real claude (`exec`, so `run_eval` still stops the real process) and
 * sends its output through `tee` into one file per call, named by its process id. It loads the
 * project's settings only (`--setting-sources project`), so the account's own skills and plugins
 * stay out of the run and cannot take a prompt meant for the skill under test.
 */
export const CLAUDE_SHIM = `#!/usr/bin/env bash
exec "$SKILL_EVALS_REAL_CLAUDE" --setting-sources project "$@" > >(tee -a "$SKILL_EVALS_STREAM_DIR/$$.jsonl")
`

/** The model name Claude Code gives a message it made itself, such as a sign-in error. */
const SYNTHETIC = '<synthetic>'

const USAGE_KEYS = [
  'input_tokens',
  'output_tokens',
  'cache_read_input_tokens',
  'cache_creation_input_tokens',
]
const zero = () => Object.fromEntries(USAGE_KEYS.map((key) => [key, 0]))
const pick = (usage = {}) =>
  Object.fromEntries(USAGE_KEYS.map((key) => [key, Number(usage[key]) || 0]))

/**
 * The token use and model of one `claude -p` stream. A finished call ends with a `result` event
 * holding the totals; a call `run_eval` stopped early has only the streamed messages, so their
 * `message_start` usage and the last `message_delta` output count of each message are added up.
 */
export function usageFromStream(text) {
  let model
  let failed = false
  let result
  const streamed = zero()
  let output = 0
  for (const line of text.split('\n')) {
    let event
    try {
      event = JSON.parse(line)
    } catch {
      continue
    }
    if (event?.type === 'system' && event.model) model ??= event.model
    if (event?.type === 'result' && event.is_error) failed = true
    if (event?.type === 'result' && event.usage) result = pick(event.usage)
    const inner = event?.type === 'stream_event' ? event.event : undefined
    if (inner?.type === 'message_start') {
      streamed.output_tokens += output
      const usage = pick(inner.message?.usage)
      for (const key of USAGE_KEYS) if (key !== 'output_tokens') streamed[key] += usage[key]
      output = usage.output_tokens
      if (inner.message?.model !== SYNTHETIC) model ??= inner.message?.model
    }
    if (inner?.type === 'message_delta') output = Number(inner.usage?.output_tokens) || output
  }
  streamed.output_tokens += output
  return { model, failed, ...(result ?? streamed) }
}

/** The first executable `name` on `searchPath`, or undefined. */
export function findOnPath(name, searchPath = process.env.PATH ?? '') {
  for (const dir of searchPath.split(path.delimiter).filter(Boolean)) {
    const file = path.join(dir, name)
    try {
      fs.accessSync(file, fs.constants.X_OK)
      if (fs.statSync(file).isFile()) return file
    } catch {
      // not in this folder
    }
  }
  return undefined
}

/** Where the skill-creator tooling is installed, or undefined. */
export function findSkillCreator(env = process.env, home = os.homedir()) {
  const candidates = [env.SKILL_CREATOR_DIR]
  for (const base of [
    path.join(home, '.claude/plugins/marketplaces'),
    path.join(home, '.claude/skills/synced'),
  ]) {
    if (!fs.existsSync(base)) continue
    for (const entry of fs.readdirSync(base)) {
      candidates.push(
        path.join(base, entry, 'skill-creator'),
        path.join(base, entry, 'plugins/skill-creator/skills/skill-creator'),
      )
    }
  }
  return candidates.find((dir) => dir && fs.existsSync(path.join(dir, 'scripts/run_eval.py')))
}

/**
 * The project a trigger run happens in: the repository's entry files and every other skill, but not
 * the skill under test. skill-creator's `run_eval` takes the first folder above its working folder
 * that holds `.claude/` as the project and offers the skill there as a temporary command. Run from
 * the repository itself, the real skill with the same description would sit beside that command,
 * and a correct pick of the real one would count as a miss; run from skill-creator's own folder,
 * the project would be the home folder, with none of the repository's instructions or sibling
 * skills, and the temporary command would land where every session sees it.
 */
export function triggerProject(root, skill, dir) {
  for (const file of ['AGENTS.md', 'CLAUDE.md']) {
    if (fs.existsSync(path.join(root, file)))
      fs.copyFileSync(path.join(root, file), path.join(dir, file))
  }
  for (const base of ['.claude/skills', SKILLS_DIR]) {
    if (!fs.existsSync(path.join(root, base))) continue
    for (const entry of fs.readdirSync(path.join(root, base), { withFileTypes: true })) {
      const from = path.join(root, base, entry.name, 'SKILL.md')
      if (!entry.isDirectory() || entry.name === skill || !fs.existsSync(from)) continue
      fs.mkdirSync(path.join(dir, base, entry.name), { recursive: true })
      fs.copyFileSync(from, path.join(dir, base, entry.name, 'SKILL.md'))
    }
  }
  fs.mkdirSync(path.join(dir, '.claude'), { recursive: true })
  return dir
}

/**
 * The skill-creator command that runs one skill's trigger evals on `model`, from `project` (see
 * `triggerProject`); `PYTHONPATH` lets `-m scripts.run_eval` import from skill-creator's folder.
 */
export function skillCreatorRunCommand({ creatorDir, root, skill, model, project }) {
  const skillPath = path.join(root, SKILLS_DIR, skill)
  return {
    cwd: project,
    env: { PYTHONPATH: creatorDir },
    args: [
      '-m',
      'scripts.run_eval',
      '--eval-set',
      path.join(skillPath, TRIGGERS_FILE),
      '--skill-path',
      skillPath,
      '--model',
      model,
      '--verbose',
    ],
  }
}

/**
 * The new tokens of a run, as the agent runs page counts them: input, cache writes and output.
 * Cache reads re-read context already paid for, so they are kept in their own field.
 */
export const newTokens = (usage) =>
  usage.input_tokens + usage.cache_creation_input_tokens + usage.output_tokens

/** The exit code of a skill-creator trigger run: it exits 0 even when cases failed, so read the summary. */
export function runExitCode({ status, stdout }) {
  if (status !== 0) return 1
  try {
    return JSON.parse(stdout).summary.failed === 0 ? 0 : 1
  } catch {
    return 1
  }
}

/**
 * A fingerprint of every file in the skill's folder, its evals included. Names are sorted by code
 * unit, not by locale, and line endings are normalised, so every machine and checkout gets the same
 * fingerprint for the same files.
 */
export function skillHash(root, skill) {
  const dir = path.join(root, SKILLS_DIR, skill)
  const hash = createHash('sha256')
  const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  const walk = (at) => {
    for (const entry of fs.readdirSync(at, { withFileTypes: true }).sort(byName)) {
      const file = path.join(at, entry.name)
      if (entry.isDirectory()) walk(file)
      else {
        const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
        hash.update(`${path.relative(dir, file).split(path.sep).join('/')}\0`).update(text)
      }
    }
  }
  walk(dir)
  return hash.digest('hex').slice(0, 16)
}

/** The parsed lines of the run log; a line that does not parse is left to the check. */
export function readRuns(root) {
  const file = path.join(root, RUNS_FILE)
  if (!fs.existsSync(file)) return []
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((line) => {
      try {
        return line.trim() ? [JSON.parse(line)] : []
      } catch {
        return []
      }
    })
}

/** The model aliases that run a skill, from the models file (empty when it names none). */
export function modelsFor(root, skill) {
  try {
    const entry = JSON.parse(fs.readFileSync(path.join(root, MODELS_FILE), 'utf8')).skills?.[skill]
    return Array.isArray(entry?.models) ? entry.models : []
  } catch {
    return []
  }
}

/**
 * Whether the runs on record cover a skill's current files: for each model that runs it, a trigger
 * run on that model that passed every case, and a task run with results, all on the same
 * fingerprint. A failed or empty run still records its cost but leaves the skill due.
 */
function covered(runs, hash, models) {
  const current = runs.filter((r) => r.skill_hash === hash && r.total > 0)
  const passed = (alias) =>
    current.some((r) => r.kind === 'trigger' && r.alias === alias && r.passed === r.total)
  return models.every(passed) && current.some((r) => r.kind === 'task')
}

/** The skills whose current files lack a passing trigger run per model and a task run on record. */
export function dueSkills(root, names = undefined) {
  const all =
    names ??
    fs
      .readdirSync(path.join(root, SKILLS_DIR), { withFileTypes: true })
      .filter(
        (e) => e.isDirectory() && fs.existsSync(path.join(root, SKILLS_DIR, e.name, 'SKILL.md')),
      )
      .map((e) => e.name)
      .sort()
  const runs = readRuns(root)
  return all.filter((name) => {
    const models = modelsFor(root, name)
    const mine = runs.filter((r) => r.skill === name)
    return models.length === 0 || !covered(mine, skillHash(root, name), models)
  })
}

/**
 * The `total_tokens` of every `timing.json` under a benchmark's folder: the figure each subagent
 * reported, which skill-creator saves per run.
 */
export function timingTokens(dir) {
  const found = []
  const walk = (at) => {
    for (const entry of fs.readdirSync(at, { withFileTypes: true })) {
      const file = path.join(at, entry.name)
      if (entry.isDirectory()) walk(file)
      else if (entry.name === 'timing.json') {
        try {
          const tokens = JSON.parse(fs.readFileSync(file, 'utf8')).total_tokens
          if (Number.isInteger(tokens) && tokens >= 0) found.push(tokens)
        } catch {
          // a timing file that does not parse counts as missing
        }
      }
    }
  }
  walk(dir)
  return found
}

/**
 * One log line from a skill-creator `benchmark.json`. Its per-run `tokens` may be a subagent total
 * or, without a `timing.json`, a character count, and neither is new tokens, so the line has no
 * `tokens`: `benchmark_tokens` adds up the `timing.json` totals, and `benchmark_tokens_complete`
 * says whether every run had one.
 */
export function lineFromBenchmark({ skill, benchmark, why, hash, timings = [] }) {
  const meta = benchmark?.metadata ?? {}
  if (meta.skill_name !== skill) {
    throw new Error(`the benchmark is for "${meta.skill_name}", not ${skill}`)
  }
  if (!meta.executor_model) throw new Error('the benchmark has no metadata.executor_model')
  const runs = Array.isArray(benchmark.runs) ? benchmark.runs : []
  const withSkill = runs.filter((run) => run.configuration === 'with_skill')
  const sum = (list, key) =>
    list.reduce((total, run) => total + (Number(run.result?.[key]) || 0), 0)
  return {
    at: new Date().toISOString(),
    skill,
    kind: 'task',
    why,
    model: meta.executor_model,
    benchmark_tokens: timings.reduce((total, tokens) => total + tokens, 0),
    benchmark_tokens_complete: runs.length > 0 && timings.length >= runs.length,
    passed: sum(withSkill, 'passed'),
    total: sum(withSkill, 'total'),
    skill_hash: hash,
  }
}

/** Appends one line to the run log, starting it on a new line if the last one was left open. */
export function appendRun(root, line) {
  const file = path.join(root, RUNS_FILE)
  const size = fs.existsSync(file) ? fs.statSync(file).size : 0
  let separator = ''
  if (size > 0) {
    const last = Buffer.alloc(1)
    const fd = fs.openSync(file, 'r')
    fs.readSync(fd, last, 0, 1, size - 1)
    fs.closeSync(fd)
    separator = last.toString() === '\n' ? '' : '\n'
  }
  fs.appendFileSync(file, `${separator}${JSON.stringify(line)}\n`)
}

/** Adds up the streams the shim copied: one file per `claude -p` call. */
export function usageFromFolder(dir) {
  const total = zero()
  const models = new Set()
  const files = fs.readdirSync(dir)
  for (const file of files) {
    const { model, failed, ...usage } = usageFromStream(
      fs.readFileSync(path.join(dir, file), 'utf8'),
    )
    if (model && !failed) models.add(model)
    for (const key of USAGE_KEYS) total[key] += usage[key]
  }
  return { calls: files.length, models: [...models].sort(), usage: total }
}
