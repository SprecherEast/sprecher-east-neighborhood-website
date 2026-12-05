/**
 * The skill evals check and command line (#1715, #1716). Every skill under `.agents/skills/`
 * carries evals in the two formats the skill-creator tooling already reads, so no format is
 * invented here:
 *
 * - `evals/evals.json`: realistic tasks, what good looks like (`expected_output`) and how it is
 *   checked (`expectations`), the skill-creator schema.
 * - `evals/trigger-evals.json`: prompts with `should_trigger`, including near-misses where the
 *   skill should not fire, the skill-creator description-optimizer schema.
 *
 * Skills still without evals sit on a baseline (`scripts/skill-evals-baseline.json`) that may only
 * shrink: the check fails a skill missing from both, a baseline entry that has evals or no longer
 * exists, and (with `--against <ref>`) a baseline that grew since that ref. It also fails a skill
 * with no model chosen for its runs (`scripts/skill-evals-models.json`) and a malformed line in the
 * run log. The model-graded runs are in `skill-evals-run.mjs` and
 * `skill-evals-commands.mjs`.
 *
 *   node scripts/skill-evals.mjs                    check (every pull request, in CI)
 *   node scripts/skill-evals.mjs --against origin/main
 *   node scripts/skill-evals.mjs due                skills changed since their last recorded run
 *   node scripts/skill-evals.mjs run <skill> [--why change|weekly]
 *   node scripts/skill-evals.mjs record <skill> <benchmark.json> [--why change|weekly]
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { parseFrontmatter } from './frontmatter.mjs'
import { dueCommand, recordCommand, runCommand } from './skill-evals-commands.mjs'
import { isText, modelProblems, runLogProblems } from './skill-evals-records.mjs'
import { MODELS_FILE, RUNS_FILE, SKILLS_DIR, TRIGGERS_FILE } from './skill-evals-run.mjs'

export const BASELINE_FILE = 'scripts/skill-evals-baseline.json'
export const EVALS_FILE = 'evals/evals.json'
export { MODELS_FILE, SKILLS_DIR, TRIGGERS_FILE }

/** The names of the skills: each folder under `.agents/skills/` that holds a `SKILL.md`. */
export function skillNames(root) {
  const dir = path.join(root, SKILLS_DIR)
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'SKILL.md')))
    .map((e) => e.name)
    .sort()
}

/** Parses `file`; a root that is not an object (or, for `list`, an array) is a problem. */
function readJson(file, label, problems, kind) {
  let value
  try {
    value = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    problems.push(`${label} is not valid JSON: ${error.message}`)
    return undefined
  }
  const ok =
    kind === 'list'
      ? Array.isArray(value)
      : value !== null && typeof value === 'object' && !Array.isArray(value)
  if (!ok) {
    problems.push(
      `${label} must hold ${kind === 'list' ? 'a list of { query, should_trigger }' : 'an object with skill_name and evals'}`,
    )
    return undefined
  }
  return value
}

function evalsProblems(name, evals) {
  const label = `${SKILLS_DIR}/${name}/${EVALS_FILE}`
  const problems = []
  if (evals.skill_name !== name) {
    problems.push(`${label}: skill_name is "${evals.skill_name}", expected "${name}"`)
  }
  if (!Array.isArray(evals.evals) || evals.evals.length === 0) {
    return [...problems, `${label}: needs at least one eval`]
  }
  const ids = new Set()
  for (const [index, item] of evals.evals.entries()) {
    const at = `${label}: eval ${index + 1}`
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      problems.push(`${at}: must be an object with id, prompt, expected_output and expectations`)
      continue
    }
    if (!Number.isInteger(item.id) || ids.has(item.id))
      problems.push(`${at}: id must be a unique integer`)
    ids.add(item.id)
    if (!isText(item.prompt))
      problems.push(`${at}: needs a prompt, the task as a user would say it`)
    if (!isText(item.expected_output))
      problems.push(`${at}: needs expected_output, what good looks like`)
    if (
      !Array.isArray(item.expectations) ||
      item.expectations.length === 0 ||
      !item.expectations.every(isText)
    ) {
      problems.push(
        `${at}: needs expectations, the checkable statements that say how it is checked`,
      )
    }
  }
  return problems
}

function triggerProblems(name, triggers) {
  const label = `${SKILLS_DIR}/${name}/${TRIGGERS_FILE}`
  if (!Array.isArray(triggers)) return [`${label}: must be a list of { query, should_trigger }`]
  const problems = []
  for (const [index, item] of triggers.entries()) {
    if (!isText(item?.query) || typeof item?.should_trigger !== 'boolean') {
      problems.push(`${label}: entry ${index + 1} needs a query and a boolean should_trigger`)
    }
  }
  if (!triggers.some((t) => t?.should_trigger === true)) {
    problems.push(`${label}: needs a prompt with should_trigger: true`)
  }
  if (!triggers.some((t) => t?.should_trigger === false)) {
    problems.push(`${label}: needs a near-miss prompt with should_trigger: false`)
  }
  return problems
}

/** What is wrong with the skills' evals and the baseline under `root`, as messages. */
export function evalProblems(root) {
  const problems = []
  const names = skillNames(root)
  const baseline = readBaseline(root, problems)
  problems.push(...modelProblems(root, names))
  for (const name of baseline) {
    if (!names.includes(name))
      problems.push(`${BASELINE_FILE} lists ${name}, which is not a skill: remove it`)
  }
  for (const name of names) {
    const dir = path.join(root, SKILLS_DIR, name)
    const frontName = parseFrontmatter(fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8'))?.name
    const hasEvals = fs.existsSync(path.join(dir, EVALS_FILE))
    if (!hasEvals) {
      if (!baseline.includes(name)) {
        problems.push(
          `${SKILLS_DIR}/${name} has no ${EVALS_FILE}: add evals (docs/guidelines/writing-rules.md#skills)`,
        )
      }
      continue
    }
    if (baseline.includes(name))
      problems.push(`${name} has evals: remove ${name} from the baseline ${BASELINE_FILE}`)
    if (frontName !== undefined && frontName !== name) {
      problems.push(
        `${SKILLS_DIR}/${name}/SKILL.md: name is "${frontName}", expected the folder name`,
      )
    }
    const evals = readJson(
      path.join(dir, EVALS_FILE),
      `${SKILLS_DIR}/${name}/${EVALS_FILE}`,
      problems,
      'object',
    )
    if (evals) problems.push(...evalsProblems(name, evals))
    if (!fs.existsSync(path.join(dir, TRIGGERS_FILE))) {
      problems.push(
        `${SKILLS_DIR}/${name} has no ${TRIGGERS_FILE}: add the should and should-not fire prompts`,
      )
      continue
    }
    const triggers = readJson(
      path.join(dir, TRIGGERS_FILE),
      `${SKILLS_DIR}/${name}/${TRIGGERS_FILE}`,
      problems,
      'list',
    )
    if (triggers) problems.push(...triggerProblems(name, triggers))
  }
  return problems
}

/** The skill names a baseline file's text holds; anything else is a problem. */
function parseBaseline(raw, label, problems) {
  let value
  try {
    value = JSON.parse(raw)
  } catch (error) {
    problems.push(`${label} is not valid JSON: ${error.message}`)
    return []
  }
  const skills = value !== null && typeof value === 'object' ? value.skills : undefined
  if (Array.isArray(value) || !Array.isArray(skills) || !skills.every(isText)) {
    problems.push(`${label} must hold an object whose skills is a list of skill names`)
    return []
  }
  return skills
}

function readBaseline(root, problems = []) {
  const file = path.join(root, BASELINE_FILE)
  if (!fs.existsSync(file)) return []
  return parseBaseline(fs.readFileSync(file, 'utf8'), BASELINE_FILE, problems)
}

/** The names in `current` that are not in `earlier`: the baseline may only shrink. */
export const baselineGrowth = (current, earlier) =>
  current.filter((name) => !earlier.includes(name))

/**
 * The baseline at `ref`: `{ error }` when the ref cannot be resolved (never skipped quietly),
 * `{ skills: undefined }` when the ref predates the baseline file.
 */
function earlierBaseline(root, ref) {
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' })
  if (
    !ref ||
    ref.startsWith('--') ||
    git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`).status !== 0
  ) {
    return {
      error:
        !ref || ref.startsWith('--')
          ? '--against needs a git ref after it'
          : `--against needs a git ref that resolves, but "${ref}" does not`,
    }
  }
  const shown = git('show', `${ref}:${BASELINE_FILE}`)
  if (shown.status !== 0) return { skills: undefined }
  const problems = []
  const skills = parseBaseline(shown.stdout, `${BASELINE_FILE} at ${ref}`, problems)
  return problems.length ? { error: problems[0] } : { skills }
}

export function main(argv, root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')) {
  const out = (line) => process.stdout.write(`${line}\n`)
  const command = { run: runCommand, record: recordCommand, due: dueCommand }[argv[2]]
  if (command) return command(argv, root, out)
  const problems = evalProblems(root)
  const againstAt = argv.indexOf('--against')
  if (againstAt !== -1) {
    const earlier = earlierBaseline(root, argv[againstAt + 1])
    if (earlier.error) problems.push(earlier.error)
    for (const name of earlier.skills ? baselineGrowth(readBaseline(root), earlier.skills) : []) {
      problems.push(
        `${BASELINE_FILE} gained ${name}: the baseline may only shrink, so add evals instead`,
      )
    }
  }
  if (fs.existsSync(path.join(root, RUNS_FILE))) {
    problems.push(...runLogProblems(fs.readFileSync(path.join(root, RUNS_FILE), 'utf8')))
  }
  if (problems.length === 0) {
    out(
      `Skill evals: ${skillNames(root).length} skills, ${readBaseline(root).length} still on the baseline`,
    )
    return 0
  }
  problems.forEach((p) => out(p))
  return 1
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv)
