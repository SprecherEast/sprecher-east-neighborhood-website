#!/usr/bin/env node
// Stop and SessionEnd hook (#1719): token use per run, from Claude Code's own records. It reads the
// session transcript and its subagents' transcripts (documented in
// https://code.claude.com/docs/en/claude-directory), hands the totals to the tool-neutral
// `scripts/agent-usage.mjs`, which keeps the ledger and the budget, and on Stop shows the user one
// warning per limit when the run or the week goes over. It never blocks and never fails the session.
// The transcript can lag the last response at Stop, so a run limit crossed in a session's last turn
// is recorded at SessionEnd but never warned; a week limit crossed then is warned in the next run.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  budgetStatus,
  collectResponses,
  ledgerFile,
  readBudget,
  readLedger,
  totalsFromResponses,
  usageWarning,
  writeRun,
} from '../../scripts/agent-usage.mjs'
import { readInput } from './io.mjs'

const TOOL = 'claude-code'

/** The first timestamp in a transcript, or null */
function firstTimestamp(text) {
  const match = /"timestamp"\s*:\s*"([^"]+)"/.exec(text)
  return match ? match[1] : null
}

/**
 * This session's run: the main transcript plus every subagent transcript beside it
 * (`<session>/subagents/agent-*.jsonl`), totalled per model. Null without a readable transcript.
 */
export function claudeRun(input, now = new Date()) {
  const transcript = input?.transcript_path
  if (typeof transcript !== 'string') return null
  let text
  try {
    text = fs.readFileSync(transcript, 'utf8')
  } catch {
    return null
  }
  const responses = collectResponses(text)
  const subagentDir = path.join(transcript.replace(/\.jsonl$/, ''), 'subagents')
  let subagents = 0
  try {
    for (const name of fs.readdirSync(subagentDir)) {
      if (!name.endsWith('.jsonl')) continue
      collectResponses(fs.readFileSync(path.join(subagentDir, name), 'utf8'), responses)
      subagents += 1
    }
  } catch {
    // No subagents ran
  }
  return {
    tool: TOOL,
    run: String(input.session_id ?? path.basename(transcript, '.jsonl')),
    start: firstTimestamp(text),
    end: now.toISOString(),
    subagents,
    models: totalsFromResponses(responses),
  }
}

/** Records the run; on Stop returns the warning to show, once per limit, else null */
export function handle(input, { ledger, budget, now = new Date() }) {
  const run = claudeRun(input, now)
  if (!run) return null
  const runs = readLedger(ledger)
  const before = runs.find((r) => r.run === run.run && r.tool === run.tool)
  const status = budgetStatus({ run, ledger: runs, budget, now })
  const { message, warned } =
    input.hook_event_name === 'Stop'
      ? usageWarning(status, before?.warned)
      : { message: null, warned: before?.warned ?? {} }
  writeRun(ledger, { ...run, warned }, { now })
  return message
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    const input = readInput()
    // The project directory stays put when the session changes directory; `cwd` follows it
    const ledger = input && ledgerFile(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd())
    if (ledger) {
      const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
      let budget = null
      try {
        budget = readBudget(root)
      } catch {
        // No readable budget: record the run with no limit
      }
      const message = handle(input, { ledger, budget })
      if (message) process.stdout.write(JSON.stringify({ systemMessage: message }))
    }
  } catch {
    // Usage tracking never gets in the way of the work
  }
}
