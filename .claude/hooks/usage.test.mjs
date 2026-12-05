import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, describe, expect, it } from 'vitest'

import { readLedger } from '../../scripts/agent-usage.mjs'
import { claudeRun, handle } from './usage.mjs'

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), 'usage.mjs')

const line = (id, model, input, timestamp = '2026-12-05T10:00:00Z') =>
  JSON.stringify({
    type: 'assistant',
    timestamp,
    message: {
      id,
      model,
      usage: {
        input_tokens: input,
        output_tokens: 0,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
      },
    },
  })

const dirs = []
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

/** A session folder like Claude Code's: `<id>.jsonl` and `<id>/subagents/agent-*.jsonl` */
function session(main, subagents = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'usage-hook-'))
  dirs.push(dir)
  const transcript = path.join(dir, 'abc.jsonl')
  fs.writeFileSync(transcript, main.join('\n'))
  if (subagents.length) {
    fs.mkdirSync(path.join(dir, 'abc', 'subagents'), { recursive: true })
    subagents.forEach((lines, i) =>
      fs.writeFileSync(path.join(dir, 'abc', 'subagents', `agent-${i}.jsonl`), lines.join('\n')),
    )
  }
  return { dir, transcript }
}

describe('claudeRun', () => {
  it('adds the subagent transcripts to the session, and counts them', () => {
    const { transcript } = session(
      [line('m1', 'opus', 10, '2026-12-05T09:00:00Z'), line('m2', 'opus', 5)],
      [[line('s1', 'sonnet', 7)], [line('s2', 'sonnet', 3)]],
    )
    const run = claudeRun({ session_id: 'abc', transcript_path: transcript })
    expect(run).toMatchObject({
      tool: 'claude-code',
      run: 'abc',
      start: '2026-12-05T09:00:00Z',
      subagents: 2,
    })
    expect(run.models.opus.input).toBe(15)
    expect(run.models.sonnet.input).toBe(10)
  })

  it('is null without a transcript it can read', () => {
    expect(claudeRun({ session_id: 'x', transcript_path: '/no/such/file.jsonl' })).toBeNull()
    expect(claudeRun({ session_id: 'x' })).toBeNull()
  })
})

describe('handle', () => {
  const budget = { newTokensPerRun: 10, newTokensPerWeek: 1000 }
  const now = new Date('2026-12-05T12:00:00Z')

  it('records the run and warns once when it goes over the run budget', () => {
    const { dir, transcript } = session([line('m1', 'opus', 50)])
    const ledger = path.join(dir, 'ledger.jsonl')
    const input = { session_id: 'abc', transcript_path: transcript, hook_event_name: 'Stop' }
    const first = handle(input, { ledger, budget, now })
    expect(first).toMatch(/run budget/)
    expect(readLedger(ledger)).toHaveLength(1)
    expect(handle(input, { ledger, budget, now })).toBeNull()
    expect(readLedger(ledger)).toHaveLength(1)
  })

  it('records at the end of a session without a warning', () => {
    const { dir, transcript } = session([line('m1', 'opus', 50)])
    const ledger = path.join(dir, 'ledger.jsonl')
    const input = { session_id: 'abc', transcript_path: transcript, hook_event_name: 'SessionEnd' }
    expect(handle(input, { ledger, budget, now })).toBeNull()
    expect(readLedger(ledger)[0].run).toBe('abc')
  })
})

describe('the hook script', () => {
  it('prints the warning as a system message for the user, and never fails the session', () => {
    const { dir, transcript } = session([line('m1', 'opus', 99_000_000)])
    execFileSync('git', ['init', '-q', dir])
    // The session has moved into another checkout: the ledger still belongs to the project
    const elsewhere = session([]).dir
    execFileSync('git', ['init', '-q', elsewhere])
    const input = JSON.stringify({
      session_id: 'abc',
      transcript_path: transcript,
      cwd: elsewhere,
      hook_event_name: 'Stop',
    })
    const env = { ...process.env, CLAUDE_PROJECT_DIR: dir }
    const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', env })
    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout).systemMessage).toMatch(/Token budget/)
    expect(fs.existsSync(path.join(dir, '.git', 'sprecher-east', 'agent-usage.jsonl'))).toBe(true)
    expect(fs.existsSync(path.join(elsewhere, '.git', 'sprecher-east'))).toBe(false)

    const broken = spawnSync(process.execPath, [HOOK], { input: 'not json', encoding: 'utf8', env })
    expect(broken.status).toBe(0)
    expect(broken.stdout).toBe('')
  })
})
