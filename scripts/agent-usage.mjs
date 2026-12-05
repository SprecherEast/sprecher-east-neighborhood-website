/**
 * Token use per agent run, with a budget and a warning (#1719). Tool-neutral: an adapter (the
 * Claude Code hook in `.claude/hooks/usage.mjs` today) reads the tool's own usage reporting and
 * hands a run here; this file keeps the ledger, checks the budget and prints the weekly report.
 * How it is read and what the numbers mean: docs/process/agent-runs.md.
 *
 * The ledger is one JSON line per run in the clone's state folder (`scripts/state-dir.mjs`), so
 * every worktree of a clone adds to the same week. Known limits, accepted for a simple warning: two
 * sessions writing at the same moment can lose one update until that session's next turn rewrites
 * it, and a resumed session counts its whole total in the week it last ran. A run is `{ tool, run, start, end, subagents, models: { <model>: totals } }`.
 *
 *   node scripts/agent-usage.mjs          the last seven days, by run, against the budget
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { stateDir, writeFileAtomic } from './state-dir.mjs'

export const BUDGET_FILE = 'scripts/agent-usage-budget.json'
const DAY = 24 * 60 * 60 * 1000
/** The report and the weekly budget look back this far */
const WEEK = 7 * DAY
/** The ledger keeps runs this long, so a weekly review can compare two weeks */
const KEEP = 35 * DAY

const empty = () => ({ input: 0, output: 0, cacheWrite: 0, cacheRead: 0, requests: 0 })

const FIELDS = {
  input: 'input_tokens',
  output: 'output_tokens',
  cacheWrite: 'cache_creation_input_tokens',
  cacheRead: 'cache_read_input_tokens',
}

/**
 * Collects the responses in a transcript in the documented JSON-lines form: each response is an
 * assistant line whose `message` has an `id`, a `model` and a `usage`. One response can be written
 * over several lines (parallel tool calls, streaming) that share the id, and an early line's output
 * count can be a placeholder (https://code.claude.com/docs/en/agent-sdk/cost-tracking), so each
 * field keeps its largest value per id. Pass the same map for every transcript of a run, so a
 * response that appears in two files counts once.
 * @param {string} text
 * @param {Map<string, {model: string, usage: Record<string, number>}>} responses
 */
export function collectResponses(text, responses = new Map()) {
  for (const raw of text.split('\n')) {
    // Most lines are tool output; skip them before parsing
    if (!raw.includes('"usage"')) continue
    let entry
    try {
      entry = JSON.parse(raw)
    } catch {
      continue
    }
    const message = entry?.type === 'assistant' ? entry.message : null
    const usage = message?.usage
    if (!usage || typeof message.model !== 'string' || message.model.startsWith('<')) continue
    const key = message.id ?? entry.requestId ?? raw
    const seen = responses.get(key) ?? { model: message.model, usage: {} }
    for (const field of Object.keys(FIELDS)) {
      const value = Number(usage[FIELDS[field]]) || 0
      seen.usage[field] = Math.max(seen.usage[field] ?? 0, value)
    }
    responses.set(key, seen)
  }
  return responses
}

/** Token totals per model from collected responses */
export function totalsFromResponses(responses) {
  const totals = {}
  for (const { model, usage } of responses.values()) {
    const sum = (totals[model] ??= empty())
    for (const field of Object.keys(FIELDS)) sum[field] += usage[field]
    sum.requests += 1
  }
  return totals
}

/** Token totals per model from one transcript */
export function totalsFromTranscript(text) {
  return totalsFromResponses(collectResponses(text))
}

/**
 * The budgeted figure: input, cache writes and output. Cache reads are left out and shown apart:
 * they are re-reads of context already paid for, priced at a tenth of fresh input or less
 * (https://platform.claude.com/docs/en/build-with-claude/prompt-caching), and would swamp the rest.
 * @param {Record<string, {input:number, output:number, cacheWrite:number}>} models
 */
export function newTokens(models = {}) {
  return Object.values(models).reduce((n, m) => n + m.input + m.cacheWrite + m.output, 0)
}

const cacheReads = (models = {}) => Object.values(models).reduce((n, m) => n + m.cacheRead, 0)

const isTotals = (m) =>
  m !== null && typeof m === 'object' && Object.keys(FIELDS).every((f) => Number.isFinite(m[f]))

/**
 * Whether a ledger line is a run this file can use. A malformed line is skipped, and the next write
 * drops it, so one bad line (another tool's adapter, a hand edit) never stops the recording.
 */
const isRun = (run) =>
  run !== null &&
  typeof run === 'object' &&
  typeof run.run === 'string' &&
  !Number.isNaN(Date.parse(run.end)) &&
  run.models !== null &&
  typeof run.models === 'object' &&
  Object.values(run.models).every(isTotals)

/** The runs in the ledger; a missing file or a malformed line counts as nothing */
export function readLedger(file) {
  let text
  try {
    text = fs.readFileSync(file, 'utf8')
  } catch {
    return []
  }
  return text.split('\n').flatMap((raw) => {
    try {
      const run = JSON.parse(raw)
      return isRun(run) ? [run] : []
    } catch {
      return []
    }
  })
}

/**
 * Puts `run` in the ledger in place of an earlier line for the same run, and drops runs older than
 * the window kept, with `writeFileAtomic`, so a symlink planted at the ledger's name is replaced,
 * never written through.
 */
export function writeRun(file, run, { now = new Date() } = {}) {
  const cutoff = now.getTime() - KEEP
  const runs = readLedger(file).filter(
    (r) => !(r.run === run.run && r.tool === run.tool) && Date.parse(r.end) >= cutoff,
  )
  runs.push(run)
  writeFileAtomic(file, runs.map((r) => JSON.stringify(r)).join('\n') + '\n')
}

/** A limit from the budget file; a missing or unusable one means no limit */
const limit = (value) => (Number.isFinite(value) && value > 0 ? value : Infinity)

/** This run's figure and the last seven days' (this run included once), against the budget */
export function budgetStatus({ run, ledger, budget, now = new Date() }) {
  const since = now.getTime() - WEEK
  const others = ledger.filter(
    (r) => !(r.run === run.run && r.tool === run.tool) && Date.parse(r.end) >= since,
  )
  const runTokens = newTokens(run.models)
  const weekTokens = others.reduce((n, r) => n + newTokens(r.models), runTokens)
  const limits = {
    newTokensPerRun: limit(budget?.newTokensPerRun),
    newTokensPerWeek: limit(budget?.newTokensPerWeek),
  }
  return {
    runTokens,
    weekTokens,
    runOver: runTokens > limits.newTokensPerRun,
    weekOver: weekTokens > limits.newTokensPerWeek,
    budget: limits,
  }
}

const fmt = (n) => n.toLocaleString('en-US')

/**
 * The warning for a run or a week over budget, once per limit per run: `warned` says which were
 * already shown. Null message when there is nothing new to say.
 */
export function usageWarning(status, warned = {}) {
  const parts = []
  const next = { ...warned }
  if (status.runOver && !warned.run) {
    parts.push(
      `this run has used ${fmt(status.runTokens)} new tokens, over the run budget of ${fmt(status.budget.newTokensPerRun)}`,
    )
    next.run = true
  }
  if (status.weekOver && !warned.week) {
    parts.push(
      `the last seven days have used ${fmt(status.weekTokens)}, over the week budget of ${fmt(status.budget.newTokensPerWeek)}`,
    )
    next.week = true
  }
  if (!parts.length) return { message: null, warned: next }
  return {
    message:
      `Token budget: ${parts.join('; ')}. Finish the current step, hand off with a comment if ` +
      `the work is not done, and tell the owner. \`npm run agent-usage\` shows the week; the ` +
      `budget is in ${BUDGET_FILE} (docs/process/agent-runs.md).`,
    warned: next,
  }
}

/** The last seven days as plain text: one line per run, then the totals against the budget */
export function report({ ledger, budget, now = new Date() }) {
  const since = now.getTime() - WEEK
  const week = ledger
    .filter((r) => Date.parse(r.end) >= since)
    .sort((a, b) => Date.parse(a.end) - Date.parse(b.end))
  const lines = [`Agent runs in the last seven days (new tokens = input + cache writes + output)`]
  for (const r of week) {
    const tokens = newTokens(r.models)
    const over = tokens > budget.newTokensPerRun ? '  over the run budget' : ''
    const models = Object.keys(r.models ?? {}).join(', ') || 'no model'
    const subagents = r.subagents ? `, ${r.subagents} subagent runs` : ''
    lines.push(
      `${r.end.slice(0, 16).replace('T', ' ')}  ${r.tool}  ${r.run.slice(0, 8)}  ` +
        `${fmt(tokens)} new, ${fmt(cacheReads(r.models))} cache reads  (${models}${subagents})${over}`,
    )
  }
  const total = week.reduce((n, r) => n + newTokens(r.models), 0)
  const verdict = total > budget.newTokensPerWeek ? '  OVER the week budget' : ''
  lines.push(
    `Week: ${fmt(total)} of ${fmt(budget.newTokensPerWeek)} new tokens in ${week.length} runs${verdict}`,
  )
  return lines.join('\n')
}

/** The ledger file for the clone that holds `dir`, or null outside a git checkout */
export function ledgerFile(dir) {
  const state = stateDir(dir)
  return state ? path.join(state, 'agent-usage.jsonl') : null
}

/** The budget committed next to this script */
export function readBudget(root) {
  return JSON.parse(fs.readFileSync(path.join(root, BUDGET_FILE), 'utf8'))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const file = ledgerFile(process.cwd())
  console.log(report({ ledger: file ? readLedger(file) : [], budget: readBudget(root) }))
  if (!file) console.log('Not in a git checkout, so there is no ledger to read.')
}
