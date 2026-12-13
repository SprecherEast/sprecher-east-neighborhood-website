// The hand-off of a deploy whose runner can't reach the server (#1825): one new `Deploy to VPS` run
// on main, numbered one higher, and none once the last run has tried.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import yaml from 'js-yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SCRIPT = path.join(HERE, 'deploy-handoff.sh')
const load = (name) => yaml.load(fs.readFileSync(path.join(HERE, '..', 'workflows', name), 'utf8'))

let dir

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-handoff-'))
  // A stand-in for the GitHub CLI that records its arguments and answers like the dispatch API.
  fs.writeFileSync(
    path.join(dir, 'gh'),
    `#!/usr/bin/env bash
printf '%s\\n' "$@" > "$GH_ARGS"
echo "https://github.com/o/r/actions/runs/42"
`,
    { mode: 0o755 },
  )
})

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

function run(env) {
  const args = path.join(dir, `args-${Math.random()}`)
  const result = spawnSync('bash', [SCRIPT], {
    encoding: 'utf8',
    env: { PATH: `${dir}:${process.env.PATH}`, GH_TOKEN: 'x', REPO: 'o/r', GH_ARGS: args, ...env },
  })
  const called = fs.existsSync(args) ? fs.readFileSync(args, 'utf8').split('\n') : null
  return { ...result, called }
}

describe('deploy-handoff.sh', () => {
  it('starts run 2 of Deploy to VPS on main from the first run', () => {
    const r = run({})
    expect(r.status).toBe(0)
    expect(r.called).toEqual(
      expect.arrayContaining([
        'repos/o/r/actions/workflows/deploy.yml/dispatches',
        'ref=main',
        'inputs[attempt]=2',
      ]),
    )
    expect(r.stdout).toContain('::warning title=Deploy hand-off::')
    expect(r.stdout).toContain(
      'run 2 of 3 starts on a fresh runner: https://github.com/o/r/actions/runs/42',
    )
  })

  it('tells the next run whether the first was started by hand, so a redeploy stays one', () => {
    expect(run({}).called).toContain('inputs[by_hand]=false')
    expect(run({ BY_HAND: 'true' }).called).toContain('inputs[by_hand]=true')
    const bad = run({ BY_HAND: 'yes' })
    expect(bad.status).toBe(1)
    expect(bad.called).toBeNull()
  })

  it('counts on from the run it is in', () => {
    expect(run({ ATTEMPT: '2' }).called).toContain('inputs[attempt]=3')
  })

  it('starts nothing from the last run, and says so', () => {
    const r = run({ ATTEMPT: '3' })
    expect(r.status).toBe(0)
    expect(r.called).toBeNull()
    expect(r.stdout).toMatch(/::error title=Deploy hand-off::run 3 of 3 .*no new run was started/)
  })

  it('takes a different limit', () => {
    expect(run({ ATTEMPT: '3', MAX_ATTEMPT: '4' }).called).toContain('inputs[attempt]=4')
    expect(run({ ATTEMPT: '1', MAX_ATTEMPT: '1' }).called).toBeNull()
  })

  it('refuses an attempt number that is not a single digit', () => {
    for (const attempt of ['0', '10', 'x', '1; echo']) {
      const r = run({ ATTEMPT: attempt })
      expect(r.status).toBe(1)
      expect(r.called).toBeNull()
    }
  })
})

describe('the deploy workflow wiring of the hand-off', () => {
  const deploy = load('deploy.yml')

  it.each(['preflight', 'deploy'])(
    'job "%s" waits for the server and hands off only when it never answered',
    (id) => {
      const { steps, permissions } = deploy.jobs[id]
      const ssh = steps.find((s) => s.id === 'ssh')
      expect(ssh.uses).toBe('./.github/actions/vps-ssh')
      expect(Number(ssh.with.tries)).toBeGreaterThan(1)
      const handoff = steps.find((s) => String(s.run ?? '').includes('deploy-handoff.sh'))
      expect(handoff.if).toBe("failure() && steps.ssh.outputs.reachable == 'false'")
      expect(handoff.env.ATTEMPT).toContain('inputs.attempt')
      expect(handoff.env.BY_HAND).toContain("github.event_name == 'workflow_dispatch'")
      expect(handoff.env.BY_HAND).toContain("inputs.by_hand == 'true'")
      expect(permissions.actions).toBe('write')
    },
  )

  it('a hand-off plans as a redeploy only when the first run was started by hand', () => {
    const plan = deploy.jobs.preflight.steps.find((s) => s.id === 'plan')
    expect(plan.env.EVENT).toBe(
      "${{ (inputs.attempt || '1') == '1' && github.event_name || (inputs.by_hand == 'true' && 'workflow_dispatch' || 'push') }}",
    )
  })

  it('gives the server report a time limit, so it never holds up the deploy', () => {
    const report = deploy.jobs.preflight.steps.find((s) =>
      String(s.run ?? '').includes('server-network-facts.sh'),
    )
    expect(report['continue-on-error']).toBe(true)
    expect(report['timeout-minutes']).toBeLessThanOrEqual(5)
  })

  it('the build job, which runs npm install scripts, cannot start runs', () => {
    expect(deploy.jobs.build.permissions).toEqual({ contents: 'read' })
  })

  it('takes the attempt number both when called and when started by hand', () => {
    expect(deploy.on.workflow_call.inputs.attempt.default).toBe('1')
    expect(deploy.on.workflow_dispatch.inputs.attempt.default).toBe('1')
  })

  it('CI lets the deploy it calls start a run', () => {
    const caller = Object.values(load('ci.yml').jobs).find(
      (job) => job.uses === './.github/workflows/deploy.yml',
    )
    expect(caller.permissions.actions).toBe('write')
  })
})
