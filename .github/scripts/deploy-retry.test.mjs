// The re-run of a deploy whose runner got no answer from the server (#1825): GitHub's own re-run of
// the failed jobs, once, and only when every failed job says the server never answered.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import yaml from 'js-yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SCRIPT = path.join(HERE, 'deploy-retry.sh')
const load = (name) => yaml.load(fs.readFileSync(path.join(HERE, '..', 'workflows', name), 'utf8'))

const NO_ANSWER = {
  title: 'SSH',
  annotation_level: 'failure',
  message:
    'the server gave this runner no answer on its SSH port, 5 tries over 330 s. Runner address: 203.0.113.7.',
}
const OTHER = { title: 'Preflight', annotation_level: 'failure', message: 'less than 3 GB free' }

let dir

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-retry-'))
  // A stand-in for the GitHub CLI: answers the jobs and annotations from $FAKE (JSON), runs the
  // caller's --jq filter with the real jq, and records every call.
  fs.writeFileSync(
    path.join(dir, 'gh'),
    `#!/usr/bin/env bash
echo "$*" >> "$GH_CALLS"
filter=""; url=""
while [ $# -gt 0 ]; do
  case "$1" in
    --jq) filter="$2"; shift 2 ;;
    -X) shift 2 ;;
    api) shift ;;
    *) url="$1"; shift ;;
  esac
done
case "$url" in
  */rerun-failed-jobs) exit 0 ;;
  */commits/main) body=$(jq '{sha: (.main // "abc")}' <<<"$FAKE") ;;
  */jobs*) body=$(jq '{jobs: .jobs}' <<<"$FAKE") ;;
  */check-runs/*/annotations*) id=\${url#*/check-runs/}; id=\${id%%/*}; body=$(jq --arg id "$id" '.annotations[$id]' <<<"$FAKE") ;;
esac
jq -r "$filter" <<<"$body"
`,
    { mode: 0o755 },
  )
})

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

const job = (id, conclusion = 'failure') => ({
  name: `deploy / job ${id}`,
  conclusion,
  check_run_url: `https://api.github.com/repos/o/r/check-runs/${id}`,
})

function run(fake, env = {}) {
  const calls = path.join(dir, `calls-${Math.random()}`)
  fs.writeFileSync(calls, '')
  const result = spawnSync('bash', [SCRIPT], {
    encoding: 'utf8',
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      GH_TOKEN: 'x',
      REPO: 'o/r',
      RUN_ID: '42',
      ATTEMPT: '1',
      HEAD_SHA: 'abc',
      GH_CALLS: calls,
      FAKE: JSON.stringify(fake),
      ...env,
    },
  })
  const made = fs.readFileSync(calls, 'utf8').split('\n').filter(Boolean)
  return { ...result, made, reran: made.some((c) => c.includes('rerun-failed-jobs')) }
}

describe('deploy-retry.sh', () => {
  it('re-runs the failed jobs when the server never answered the runner', () => {
    const r = run({ jobs: [job(1), job(2, 'success')], annotations: { 1: [NO_ANSWER] } })
    expect(r.status).toBe(0)
    expect(r.made).toContain('api -X POST repos/o/r/actions/runs/42/rerun-failed-jobs')
    expect(r.made.some((c) => c.includes('repos/o/r/actions/runs/42/attempts/1/jobs'))).toBe(true)
    expect(r.stdout).toContain('::warning title=Deploy retry::')
  })

  it('re-runs nothing when a job failed for another reason', () => {
    const r = run({
      jobs: [job(1), job(3)],
      annotations: { 1: [NO_ANSWER], 3: [OTHER] },
    })
    expect(r.status).toBe(0)
    expect(r.reran).toBe(false)
    expect(r.stdout).toContain('another reason')
  })

  it('takes no annotation but an SSH error that says the server never answered', () => {
    const lookalike = { ...OTHER, message: NO_ANSWER.message }
    expect(run({ jobs: [job(1)], annotations: { 1: [lookalike] } }).reran).toBe(false)
  })

  it('re-runs nothing once a newer commit is on main, whose own deploy brings these changes', () => {
    const r = run({ main: 'def', jobs: [job(1)], annotations: { 1: [NO_ANSWER] } })
    expect(r.status).toBe(0)
    expect(r.reran).toBe(false)
    expect(r.stdout).toContain('a newer commit is on main')
  })

  it('re-runs nothing when no job failed', () => {
    const r = run({ jobs: [job(1, 'success')], annotations: {} })
    expect(r.reran).toBe(false)
  })

  it('re-runs once: nothing from an attempt that was already a re-run', () => {
    const r = run({ jobs: [job(1)], annotations: { 1: [NO_ANSWER] } }, { ATTEMPT: '2' })
    expect(r.status).toBe(0)
    expect(r.made).toEqual([])
    expect(r.stdout).toContain('already a re-run')
  })

  it('refuses a run id or attempt that is not a number', () => {
    expect(run({}, { RUN_ID: '42; echo' }).status).toBe(1)
    expect(run({}, { ATTEMPT: 'x' }).made).toEqual([])
  })

  it('looks for the words that wait-for-server.sh prints when it gives up', () => {
    const wait = fs.readFileSync(path.join(HERE, 'wait-for-server.sh'), 'utf8')
    expect(wait).toContain(
      '::error title=SSH::the server gave this runner no answer on its SSH port',
    )
    expect(fs.readFileSync(SCRIPT, 'utf8')).toContain("MARK='no answer on its SSH port'")
  })
})

describe('deploy-retry.yml', () => {
  const workflow = load('deploy-retry.yml')
  const on = workflow.on ?? workflow[true]
  const retry = workflow.jobs.retry

  it('follows the runs that deploy', () => {
    expect(on.workflow_run.workflows).toEqual([load('ci.yml').name, load('deploy.yml').name])
    expect(on.workflow_run.types).toEqual(['completed'])
  })

  it('acts only on a failed first attempt of a push or a run by hand on main, here', () => {
    for (const part of [
      "conclusion == 'failure'",
      'run_attempt == 1',
      "head_branch == 'main'",
      'head_repository.full_name == github.repository',
      "event == 'push'",
      "event == 'workflow_dispatch'",
    ]) {
      expect(retry.if).toContain(part)
    }
  })

  it('asks for no more than re-running and reading annotations, and keeps no token', () => {
    expect(workflow.permissions).toEqual({ contents: 'read', actions: 'write', checks: 'read' })
    expect(retry.permissions).toBeUndefined()
    expect(retry.steps[0].with['persist-credentials']).toBe(false)
  })

  it("passes the run's commit, so a stale run is not re-run", () => {
    expect(retry.steps.at(-1).env.HEAD_SHA).toBe('${{ github.event.workflow_run.head_sha }}')
  })

  it('the wait is opt-in, so the preview steps keep their own retries (#1676)', () => {
    const action = (name) =>
      yaml.load(fs.readFileSync(path.join(HERE, '..', 'actions', name, 'action.yml'), 'utf8'))
    expect(action('vps-ssh').inputs.tries.default).toBe('0')
    const previewSsh = action('preview-ssh').runs.steps.find((s) =>
      String(s.uses ?? '').includes('vps-ssh'),
    )
    expect(previewSsh.with?.tries).toBeUndefined()
  })

  it('the deploy jobs wait for the server before they give up', () => {
    const deploy = load('deploy.yml')
    for (const id of ['preflight', 'deploy']) {
      const ssh = deploy.jobs[id].steps.find((s) => s.uses === './.github/actions/vps-ssh')
      expect(Number(ssh.with.tries), id).toBeGreaterThan(1)
    }
  })

  it('the server report has a time limit, so it never holds up the deploy', () => {
    const report = load('deploy.yml').jobs.preflight.steps.find((s) =>
      String(s.run ?? '').includes('server-network-facts.sh'),
    )
    expect(report['continue-on-error']).toBe(true)
    expect(report['timeout-minutes']).toBeLessThanOrEqual(5)
  })
})
