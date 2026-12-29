// The re-run of a deploy whose runner got no answer from the server (#1825): GitHub's own re-run of
// the deploy's failed job, once, whatever happened to jobs the deploy doesn't wait for (#2226).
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
const TIME_LIMIT = {
  title: '',
  annotation_level: 'failure',
  message: 'The job has exceeded the maximum execution time of 30m0s',
}
const BY_HAND = {
  title: '',
  annotation_level: 'failure',
  message: 'The run was canceled by @someone.',
}
const EXIT_1 = {
  title: '',
  annotation_level: 'failure',
  message: 'Process completed with exit code 1.',
}
// The checks the deploy waits for, from the script that holds the list
const REQUIRED = fs
  .readFileSync(path.join(HERE, 'require-checks.sh'), 'utf8')
  .match(/REQUIRED="\$\{REQUIRED:-(.+)\}"/)[1]
  .split(',')
const OTHER = { title: 'Preflight', annotation_level: 'failure', message: 'less than 3 GB free' }

let dir

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-retry-'))
  // A stand-in for the GitHub CLI: answers the run, its jobs, the push runs' checks and the
  // annotations from $FAKE (JSON), runs the caller's --jq filter with the real jq, and records every call.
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
if [ -n "\${GH_FAILS:-}" ] && [[ "$url" == *"$GH_FAILS"* ]]; then echo '{"message":"Server Error"}'; exit 1; fi
case "$url" in
  */rerun*) exit 0 ;;
  */commits/main) body=$(jq '{sha: (.main // "abc")}' <<<"$FAKE") ;;
  */actions/runs[?]*) body='{"workflow_runs": [{"id": 7}]}' ;;
  */attempts/*/jobs*) body=$(jq '{jobs: .jobs}' <<<"$FAKE") ;;
  */actions/runs/7/jobs*) body=$(jq '{jobs: .checks}' <<<"$FAKE") ;;
  */actions/runs/42) body=$(jq '{run_attempt: (.attempt // 1)}' <<<"$FAKE") ;;
  */check-runs/*/annotations*) id=\${url#*/check-runs/}; id=\${id%%/*}; body=$(jq --arg id "$id" '.annotations[$id] // []' <<<"$FAKE") ;;
esac
jq -r "$filter" <<<"$body"
`,
    { mode: 0o755 },
  )
})

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

let nextId = 100
const job = (name, conclusion = 'failure', id = nextId++) => ({
  id,
  name,
  conclusion,
  check_run_url: `https://api.github.com/repos/o/r/check-runs/${id}`,
})
const checks = (changed = {}) =>
  REQUIRED.map((name) => ({ name, status: 'completed', conclusion: changed[name] ?? 'success' }))

/** A CI run on main whose Preflight got no answer from the server, plus `others`. */
const unreachable = (...others) => ({
  checks: checks(),
  jobs: [
    job('Type-check & Build', 'success'),
    ...others,
    job('Deploy / Preflight', 'failure', 1),
    job('Deploy / Build release', 'skipped'),
    job('Deploy / Deploy', 'skipped'),
  ],
  annotations: { 1: [EXIT_1, NO_ANSWER] },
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
      FAKE: JSON.stringify({ checks: checks(), ...fake }),
      ...env,
    },
  })
  const made = fs.readFileSync(calls, 'utf8').split('\n').filter(Boolean)
  return { ...result, made, reran: made.filter((c) => c.includes('/rerun')) }
}

const PREFLIGHT_AGAIN = ['api -X POST repos/o/r/actions/jobs/1/rerun']

describe('deploy-retry.sh', () => {
  it('re-runs the deploy job whose runner the server never answered, and only that job', () => {
    const r = run(unreachable())
    expect(r.status).toBe(0)
    expect(r.reran).toEqual(PREFLIGHT_AGAIN)
    expect(r.made.some((c) => c.includes('repos/o/r/actions/runs/42/attempts/1/jobs'))).toBe(true)
    expect(r.stdout).toContain('::warning title=Deploy retry::')
  })

  // CI run 52521615885, attempt 1: `npm audit` failed the Intelligence check, which isn't required
  it('re-runs the deploy when a check it does not wait for failed too', () => {
    const fake = unreachable(
      job('Unused code (knip)', 'success'),
      job('Intelligence check', 'failure', 2),
      job('End-to-end tests', 'success'),
      job('JavaScript budget', 'success'),
    )
    fake.annotations[2] = [EXIT_1]
    const r = run(fake)
    expect(r.status).toBe(0)
    expect(r.reran).toEqual(PREFLIGHT_AGAIN)
  })

  it('re-runs the last deploy job too, and in a run of Deploy to VPS by hand', () => {
    const annotations = { 3: [NO_ANSWER] }
    const names = ['Preflight', 'Build release', 'Deploy']
    for (const prefix of ['Deploy / ', '']) {
      const jobs = names.map((name, i) => job(prefix + name, i < 2 ? 'success' : 'failure', i + 1))
      expect(run({ jobs, annotations }).reran).toEqual([
        'api -X POST repos/o/r/actions/jobs/3/rerun',
      ])
    }
  })

  it.each(REQUIRED)('re-runs nothing when %s, which the deploy waits for, failed', (name) => {
    const r = run({ ...unreachable(), checks: checks({ [name]: 'failure' }) })
    expect(r.status).toBe(0)
    expect(r.reran).toEqual([])
    expect(r.stdout).toContain(`${name} finished with 'failure'`)
    expect(r.stdout).not.toContain('::error')
  })

  it('re-runs nothing when the build failed, so the deploy never started', () => {
    const jobs = [job('Type-check & Build'), job('Deploy', 'skipped')]
    expect(run({ jobs, checks: checks({ 'Type-check & Build': 'failure' }) }).reran).toEqual([])
  })

  it.each(['Preflight', 'Build release', 'Deploy'])(
    're-runs nothing when %s failed for another reason',
    (name) => {
      const jobs = [job(`Deploy / ${name}`, 'failure', 3)]
      const r = run({ jobs, annotations: { 3: [EXIT_1, OTHER] } })
      expect(r.status).toBe(0)
      expect(r.reran).toEqual([])
      expect(r.stdout).toContain('another reason')
    },
  )

  it('re-runs nothing when the deploy was cancelled, or more than one of its jobs failed', () => {
    const cancelled = [job('Deploy / Preflight', 'success'), job('Deploy / Deploy', 'cancelled', 1)]
    const two = [job('Deploy / Preflight', 'failure', 1), job('Deploy / Deploy', 'failure', 2)]
    for (const jobs of [cancelled, two]) {
      const r = run({ jobs, annotations: { 1: [NO_ANSWER], 2: [NO_ANSWER] } })
      expect(r.reran).toEqual([])
      expect(r.stdout).toContain('another reason')
    }
  })

  it('takes no annotation but an SSH error that says the server never answered', () => {
    const lookalike = { ...OTHER, message: NO_ANSWER.message }
    expect(run({ ...unreachable(), annotations: { 1: [lookalike] } }).reran).toEqual([])
  })

  it("takes the annotation from the deploy's own jobs only", () => {
    const fake = unreachable(job('Intelligence check', 'failure', 2))
    fake.annotations = { 1: [OTHER], 2: [NO_ANSWER] }
    expect(run(fake).reran).toEqual([])
  })

  it('re-runs the deploy when another job ran past its time limit, not when someone cancelled', () => {
    const fake = unreachable(job('End-to-end tests', 'cancelled', 2))
    fake.annotations[2] = [TIME_LIMIT]
    expect(run(fake).reran).toEqual(PREFLIGHT_AGAIN)
    fake.annotations[2] = [BY_HAND]
    const r = run(fake)
    expect(r.status).toBe(0)
    expect(r.reran).toEqual([])
    expect(r.stdout).toContain('was cancelled')
  })

  it('re-runs nothing once a newer commit is on main, whose own deploy brings these changes', () => {
    const r = run({ ...unreachable(), main: 'def' })
    expect(r.status).toBe(0)
    expect(r.reran).toEqual([])
    expect(r.stdout).toContain('a newer commit is on main')
  })

  it('re-runs nothing when the deploy did not fail', () => {
    const jobs = [job('Intelligence check'), job('Deploy / Deploy', 'success')]
    const r = run({ jobs })
    expect(r.reran).toEqual([])
    expect(r.stdout).toContain('did not fail')
  })

  it('re-runs once: nothing from an attempt that was already a re-run', () => {
    const r = run(unreachable(), { ATTEMPT: '2' })
    expect(r.status).toBe(0)
    expect(r.made).toEqual([])
    expect(r.stdout).toContain('already a re-run')
  })

  it('re-runs once: nothing when the run was started again since, by hand or by this script', () => {
    const r = run({ ...unreachable(), attempt: 2 })
    expect(r.status).toBe(0)
    expect(r.reran).toEqual([])
    expect(r.stdout).toContain('already started again')
  })

  it.each([
    '/attempts/1/jobs',
    '/check-runs/1/',
    '/check-runs/2/',
    '/actions/runs?',
    '/runs/42',
    '/commits/main',
  ])('re-runs nothing when GitHub gives no answer for %s', (part) => {
    const fake = unreachable(job('End-to-end tests', 'cancelled', 2))
    fake.annotations[2] = [TIME_LIMIT]
    expect(run(fake).reran).toEqual(PREFLIGHT_AGAIN)
    expect(run(fake, { GH_FAILS: part }).reran).toEqual([])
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

  it("tells the deploy's jobs in a CI run by the name of the job that calls deploy.yml", () => {
    const caller = Object.values(load('ci.yml').jobs).find((j) =>
      String(j.uses ?? '').endsWith('/deploy.yml'),
    )
    expect(fs.readFileSync(SCRIPT, 'utf8')).toContain(`DEPLOY_JOB='${caller.name}'`)
  })

  it('acts only on a failed first attempt of a push or a run by hand on main, here', () => {
    for (const part of [
      "conclusion == 'failure'",
      // a job past its time limit makes the whole run "cancelled"
      "conclusion == 'cancelled'",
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
