// Deploys over the private Tailscale network (#2121): the jobs that SSH to the server join the tailnet through the
// vps-ssh action, with the official action pinned to a commit and GitHub's federated identity (no stored Tailscale
// secret). Until the repository variables are set, the join is skipped and the public path is unchanged
// (the route decision itself is tested in ssh-route.test.mjs).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const load = (file) => yaml.load(fs.readFileSync(path.join(ROOT, file), 'utf8'))
const deploy = load('.github/workflows/deploy.yml')
const ci = load('.github/workflows/ci.yml')
const action = load('.github/actions/vps-ssh/action.yml')
const step = (id) => action.runs.steps.find((s) => s.id === id)
const SSH_JOBS = ['preflight', 'deploy']

// The inputs of tailscale/github-action, read from its action.yml at the pinned commit (v4.4.0). A pin bump re-checks
// them there and updates this list.
const TAILSCALE_INPUTS = [
  'authkey',
  'oauth-client-id',
  'audience',
  'oauth-secret',
  'tags',
  'version',
  'args',
  'tailscaled-args',
  'hostname',
  'timeout',
  'retry',
  'use-cache',
  'statedir',
  'sha256sum',
  'ping',
  'log-mode',
]

describe('the join step in the vps-ssh action', () => {
  const join = step('join')

  it('uses the official action pinned to a full commit SHA, with its version beside it', () => {
    expect(join.uses).toMatch(/^tailscale\/github-action@[0-9a-f]{40}$/)
    const line = fs
      .readFileSync(path.join(ROOT, '.github/actions/vps-ssh/action.yml'), 'utf8')
      .split('\n')
      .find((l) => l.includes('tailscale/github-action@'))
    expect(line).toMatch(/# v4\.\d+\.\d+$/)
  })

  it('authenticates with federated identity only, tags the node as its caller says, and keeps no cache', () => {
    expect(Object.keys(join.with).every((k) => TAILSCALE_INPUTS.includes(k))).toBe(true)
    expect(join.with).toEqual({
      'oauth-client-id': '${{ inputs.tailscale-client-id }}',
      audience: '${{ inputs.tailscale-audience }}',
      tags: '${{ inputs.tailscale-tag }}',
      ping: '${{ inputs.tailnet-host }}',
      'use-cache': 'false',
    })
  })

  it('runs only when the plan says so, and a failed join never fails the job (the route falls back)', () => {
    expect(join.if).toBe("steps.plan.outputs.join == 'true'")
    expect(join['continue-on-error']).toBe(true)
    const names = action.runs.steps.map((s) => s.id)
    expect(names.indexOf('plan')).toBeLessThan(names.indexOf('join'))
    expect(names.indexOf('join')).toBeLessThan(names.indexOf('route'))
    expect(step('route').env.JOINED).toBe('${{ steps.join.outcome }}')
  })

  it('has inputs that default to empty, so callers that pass none (previews) keep the public path', () => {
    for (const name of ['tailnet-host', 'tailscale-client-id', 'tailscale-audience']) {
      expect(action.inputs[name].default, name).toBe('')
      expect(action.inputs[name].required, name).toBe(false)
    }
  })

  it('tags the node tag:ci unless the caller says otherwise, and names that tag in the route warning', () => {
    expect(action.inputs['tailscale-tag'].default).toBe('tag:ci')
    expect(action.inputs['tailscale-tag'].required).toBe(false)
    expect(step('route').env.TS_TAG).toBe('${{ inputs.tailscale-tag }}')
  })

  it('points ssh and the wait at the tailnet host only when the route is the tailnet', () => {
    const chosen =
      "${{ steps.route.outputs.route == 'tailnet' && inputs.tailnet-host || inputs.host }}"
    const config = action.runs.steps.find((s) => String(s.run ?? '').includes('Host vps'))
    const wait = action.runs.steps.find((s) => String(s.run ?? '').includes('wait-for-server.sh'))
    expect(config.env.HOST).toBe(chosen)
    expect(wait.env.HOST).toBe(chosen)
    // the host key stays pinned under the public name, whichever route ssh takes
    expect(config.env.PUBLIC_HOST).toBe('${{ inputs.host }}')
    expect(config.run).toContain('HostKeyAlias $alias')
  })
})

describe('the deploy workflow', () => {
  it.each(SSH_JOBS)(
    '%s passes the three repository variables, never a secret, to vps-ssh',
    (id) => {
      const ssh = deploy.jobs[id].steps.find((s) => s.uses === './.github/actions/vps-ssh')
      expect(ssh.with['tailnet-host']).toBe('${{ vars.VPS_TAILNET_HOST }}')
      expect(ssh.with['tailscale-client-id']).toBe('${{ vars.TS_OAUTH_CLIENT_ID }}')
      expect(ssh.with['tailscale-audience']).toBe('${{ vars.TS_AUDIENCE }}')
      expect(ssh.with['tailscale-tag']).toBeUndefined() // the default, tag:ci
    },
  )

  it.each(SSH_JOBS)(
    '%s alone may ask for an OIDC token, and keeps the read permissions it had',
    (id) => {
      expect(deploy.jobs[id].permissions).toEqual({
        contents: 'read',
        actions: 'read',
        'id-token': 'write',
      })
    },
  )

  it('gives no other job, and not the workflow as a whole, an OIDC token', () => {
    expect(deploy.permissions['id-token']).toBeUndefined()
    for (const [id, job] of Object.entries(deploy.jobs)) {
      if (SSH_JOBS.includes(id)) continue
      expect(job.permissions?.['id-token'], id).toBeUndefined()
    }
  })

  it('is called by CI with id-token allowed, or GitHub would refuse to start the deploy', () => {
    const caller = Object.values(ci.jobs).find(
      (job) => job.uses === './.github/workflows/deploy.yml',
    )
    expect(caller.permissions['id-token']).toBe('write')
    expect(ci.permissions['id-token']).toBeUndefined()
  })
})

describe("the deploy step for the server's own node", () => {
  const join = deploy.jobs.deploy.steps.find((s) => String(s.name ?? '').includes('tailnet'))

  it('pipes the one-time auth key to the install script over stdin, never as an argument', () => {
    expect(join.env.TS_SERVER_AUTHKEY).toBe('${{ secrets.TS_SERVER_AUTHKEY }}')
    expect(join.run).toMatch(
      /printf '%s' "\$TS_SERVER_AUTHKEY" \| ssh vps "bash [^"]*install-tailscale\.sh --authkey-stdin"/,
    )
    expect(join.run.replace(/printf '%s' "\$TS_SERVER_AUTHKEY" \|/, '')).not.toContain(
      'TS_SERVER_AUTHKEY',
    )
    expect(join.run).not.toMatch(/\bset -x\b/)
  })

  it('runs after the release is live, with its own time limit', () => {
    const names = deploy.jobs.deploy.steps.map((s) => s.name ?? '')
    expect(names.indexOf(join.name)).toBeGreaterThan(
      names.findIndex((n) => n.startsWith('Put the release live')),
    )
    expect(join.if).toContain("steps.order.outputs.skip != 'true'")
    expect(join['timeout-minutes']).toBeLessThan(deploy.jobs.deploy['timeout-minutes'])
  })
})
