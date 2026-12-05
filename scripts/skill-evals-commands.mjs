/**
 * The commands for the model-graded runs of the skill evals (#1716): `due`, `run` and `record`.
 * The pieces they use, and why the runs happen only when a skill changes and in the weekly review,
 * are in `skill-evals-run.mjs`.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  CLAUDE_SHIM,
  MODELS_FILE,
  RUNS_FILE,
  SKILLS_DIR,
  TRIGGERS_FILE,
  appendRun,
  dueSkills,
  findOnPath,
  findSkillCreator,
  modelsFor,
  lineFromBenchmark,
  newTokens,
  runExitCode,
  skillCreatorRunCommand,
  skillHash,
  timingTokens,
  triggerProject,
  usageFromFolder,
} from './skill-evals-run.mjs'
import { RUN_REASONS } from './skill-evals-records.mjs'

const isSkill = (root, name) =>
  Boolean(name) && fs.existsSync(path.join(root, SKILLS_DIR, name, 'SKILL.md'))
/** The reason given with `--why`, `change` when none; undefined when it is not one we record. */
const whyOf = (argv) => {
  const why = argv.includes('--why') ? argv[argv.indexOf('--why') + 1] : 'change'
  return RUN_REASONS.includes(why) ? why : undefined
}

/** `due`: the skills to run, one per line; the weekly review runs each of them. */
export function dueCommand(argv, root, out) {
  const due = dueSkills(root)
  due.forEach((name) => out(name))
  if (due.length === 0) out('No skill changed since its last recorded run')
  return 0
}

/** `record <skill> <benchmark.json>`: one log line for a task-eval run. */
export function recordCommand(argv, root, out) {
  const [skill, file] = [argv[3], argv[4]]
  if (!isSkill(root, skill) || !file || !fs.existsSync(file) || !whyOf(argv)) {
    out('Usage: node scripts/skill-evals.mjs record <skill> <benchmark.json> [--why change|weekly]')
    return 2
  }
  const benchmark = JSON.parse(fs.readFileSync(file, 'utf8'))
  const timings = timingTokens(path.dirname(path.resolve(file)))
  const line = lineFromBenchmark({
    skill,
    benchmark,
    why: whyOf(argv),
    hash: skillHash(root, skill),
    timings,
  })
  appendRun(root, line)
  out(
    `Recorded in ${RUNS_FILE}: ${line.benchmark_tokens} benchmark tokens (skill-creator's subagent totals, not new tokens${line.benchmark_tokens_complete ? '' : '; some runs had no timing.json, so the figure is short'}) on ${line.model}`,
  )
  return 0
}

/**
 * `run <skill>`: the trigger evals on the skill's model, through the shim, then one log line. The
 * task evals are run by an agent as the skill-creator SKILL.md describes, and recorded with
 * `record`.
 */
export function runCommand(argv, root, out) {
  const skill = argv[3]
  if (!isSkill(root, skill) || !whyOf(argv)) {
    out('Usage: node scripts/skill-evals.mjs run <skill> [--why change|weekly]')
    return 2
  }
  if (!fs.existsSync(path.join(root, SKILLS_DIR, skill, TRIGGERS_FILE))) {
    out(`${skill} has no ${TRIGGERS_FILE} yet: add evals first`)
    return 1
  }
  const models = modelsFor(root, skill)
  const creatorDir = findSkillCreator()
  const realClaude = findOnPath('claude')
  if (models.length === 0 || !creatorDir || !realClaude) {
    out(
      models.length === 0
        ? `${skill} has no models in ${MODELS_FILE}`
        : `Not found: ${creatorDir ? 'claude on the PATH' : 'the skill-creator tooling (set SKILL_CREATOR_DIR)'}`,
    )
    return 2
  }
  let code = 0
  for (const model of models) {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-evals-'))
    // Ctrl-C ends node before `finally`, so remove the scratch folder there too.
    const interrupted = () => {
      fs.rmSync(scratch, { recursive: true, force: true })
      process.exit(130)
    }
    process.once('SIGINT', interrupted)
    try {
      const why = whyOf(argv)
      code = Math.max(
        code,
        triggerRun({ root, skill, model, creatorDir, realClaude, scratch, why, out }),
      )
    } finally {
      process.removeListener('SIGINT', interrupted)
      fs.rmSync(scratch, { recursive: true, force: true })
    }
    if (code === 2) break
  }
  return code
}

/** One trigger run in `scratch`; logs it only when its calls reached a model. */
function triggerRun({ root, skill, model, creatorDir, realClaude, scratch, why, out }) {
  const [bin, streams, project] = ['bin', 'streams', 'project'].map((name) =>
    path.join(scratch, name),
  )
  for (const dir of [bin, streams, project]) fs.mkdirSync(dir)
  fs.writeFileSync(path.join(bin, 'claude'), CLAUDE_SHIM, { mode: 0o755 })
  triggerProject(root, skill, project)
  const command = skillCreatorRunCommand({ creatorDir, root, skill, model, project })
  out(
    `Trigger evals for ${skill} on ${model}. Task evals: ${path.join(SKILLS_DIR, skill, 'evals/evals.json')}`,
  )
  const run = spawnSync('python3', command.args, {
    cwd: command.cwd,
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'inherit'],
    env: {
      ...process.env,
      ...command.env,
      PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}`,
      SKILL_EVALS_REAL_CLAUDE: realClaude,
      SKILL_EVALS_STREAM_DIR: streams,
    },
  })
  out(run.stdout ?? '')
  // `tee` may still be writing the last stream for a moment after its claude stopped.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500)
  const { calls, models, usage } = usageFromFolder(streams)
  const tokens = newTokens(usage)
  if (!reachedModel({ calls, models, tokens })) {
    out('No call reached a model (is claude signed in?): nothing recorded')
    return 2
  }
  let summary = {}
  try {
    summary = JSON.parse(run.stdout).summary ?? {}
  } catch {
    // the exit code below reports the failed run
  }
  const line = {
    at: new Date().toISOString(),
    skill,
    kind: 'trigger',
    why,
    alias: model,
    model: models.join(','),
    tokens,
    ...usage,
    calls,
    passed: Number(summary.passed) || 0,
    total: Number(summary.total) || 0,
    skill_hash: skillHash(root, skill),
  }
  appendRun(root, line)
  out(`Recorded in ${RUNS_FILE}: ${tokens} new tokens over ${calls} calls on ${line.model}`)
  return runExitCode({ status: run.status, stdout: run.stdout ?? '' })
}

/**
 * Whether a run's calls reached a model: at least one call, a real model named, and new tokens.
 * A signed-out claude answers with a synthetic message and no usage, which is not a run.
 */
export const reachedModel = ({ calls, models, tokens }) =>
  calls > 0 && models.length > 0 && tokens > 0
