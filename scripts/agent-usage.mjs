/**
 * Token use per agent run, with a budget and a warning (#1719). Tool-neutral: an adapter (the
 * Claude Code hook in `.claude/hooks/usage.mjs` today) reads the tool's own usage reporting and
 * hands a run here; this file keeps the ledger, checks the budget and prints the weekly report.
 * How it is read and what the numbers mean: docs/process/agent-runs.md.
 *
 * The ledger is one JSON line per run in the clone's git folder (`<git common dir>/sprecher-east/`),
 * so every worktree of a clone adds to the same week, nothing is committed and it goes away with
 * the clone. A run is `{ tool, run, start, end, subagents, models: { <model>: totals } }`.
 *
 *   node scripts/agent-usage.mjs          the last seven days, by run, against the budget
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const BUDGET_FILE = 'scripts/agent-usage-budget.json'
const DAY = 24 * 60 * 60 * 1000
/** The report and the weekly budget look back this far */
const WEEK = 7 * DAY
/** The ledger keeps runs this long, so a weekly review can compare two weeks */
const KEEP = 35 * DAY

const empty = () => ({ input: 0, output: 0, cacheWrite: 0, cacheRead: 0, requests: 0 })

/**
 * Token totals per model from a transcript in the documented JSON-lines form: each response is an
 * assistant line whose `message` has an `id`, a `model` and a `usage`; one response split over
 * several lines (parallel tool calls) shares the id and is counted once
 * (https://code.claude.com/docs/en/agent-sdk/cost-tracking).
 * @param {string} text
 */
export function totalsFromTranscript(text, totals = {}, seen = new Set()) {
  for (const raw of text.split('\n')) {
    if (!raw.trim()) continue
    let entry
    try {
      entry = JSON.parse(raw)
    } catch {
      continue
    }
    const message = entry?.type === 'assistant' ? entry.message : null
    const usage = message?.usage
    if (!usage || !message.model || message.model.startsWith('<')) continue
    const key = message.id ?? entry.requestId ?? raw
    if (seen.has(key)) continue
    seen.add(key)
    const sum = (totals[message.model] ??= empty())
    sum.input += usage.input_tokens ?? 0
    sum.output += usage.output_tokens ?? 0
    sum.cacheWrite += usage.cache_creation_input_tokens ?? 0
    sum.cacheRead += usage.cache_read_input_tokens ?? 0
    sum.requests += 1
  }
  return totals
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

/** The runs in the ledger; a missing file or a bad line counts as nothing */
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
      return run && typeof run.run === 'string' ? [run] : []
    } catch {
      return []
    }
  })
}

/**
 * Puts `run` in the ledger in place of an earlier line for the same run, and drops runs older than
 * the window kept. It writes a new file and renames it into place, so a symlink planted at the
 * ledger's name is replaced, never written through.
 */
export function writeRun(file, run, { now = new Date() } = {}) {
  const cutoff = now.getTime() - KEEP
  const runs = readLedger(file).filter(
    (r) => !(r.run === run.run && r.tool === run.tool) && Date.parse(r.end) >= cutoff,
  )
  runs.push(run)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.tmp`
  fs.writeFileSync(temporary, runs.map((r) => JSON.stringify(r)).join('\n') + '\n', { flag: 'wx' })
  fs.renameSync(temporary, file)
}

/** This run's figure and the last seven days' (this run included once), against the budget */
export function budgetStatus({ run, ledger, budget, now = new Date() }) {
  const since = now.getTime() - WEEK
  const others = ledger.filter(
    (r) => !(r.run === run.run && r.tool === run.tool) && Date.parse(r.end) >= since,
  )
  const runTokens = newTokens(run.models)
  const weekTokens = others.reduce((n, r) => n + newTokens(r.models), runTokens)
  return {
    runTokens,
    weekTokens,
    runOver: runTokens > budget.newTokensPerRun,
    weekOver: weekTokens > budget.newTokensPerWeek,
    budget,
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
  try {
    const common = execFileSync('git', ['rev-parse', '--git-common-dir'], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return path.join(path.resolve(dir, common), 'sprecher-east', 'agent-usage.jsonl')
  } catch {
    return null
  }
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
