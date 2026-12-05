// Workflow triggers GitHub refuses or that would hand an unreviewed pull request a write token (#1757):
// GitHub blocks `pull_request_target` by default in public repositories, so a workflow on it fails at
// startup on every pull request. The labeler and the fix summary run on `pull_request` instead; these
// tests keep it that way and keep each one's token use as narrow as that trigger needs.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const DIR = path.join(ROOT, '.github/workflows')
const files = fs.readdirSync(DIR).filter((file) => /\.ya?ml$/.test(file))
const load = (file) => yaml.load(fs.readFileSync(path.join(DIR, file), 'utf8'))
const triggersOf = (workflow) => {
  const on = workflow.on ?? workflow[true]
  return typeof on === 'string' ? [on] : Array.isArray(on) ? on : Object.keys(on ?? {})
}

describe('workflow triggers', () => {
  it.each(files)('%s does not run on pull_request_target, which GitHub blocks here', (file) => {
    expect(triggersOf(load(file))).not.toContain('pull_request_target')
  })
})

describe('labeler.yml', () => {
  const workflow = load('labeler.yml')
  const job = workflow.jobs.label

  it('runs on the pull request events that change its files', () => {
    expect(workflow.on.pull_request.types).toEqual(['opened', 'synchronize', 'reopened'])
  })

  it('asks only for the token rights labelling needs', () => {
    expect(workflow.permissions).toEqual({ contents: 'read', 'pull-requests': 'write' })
  })

  it('skips runs from a fork or from Dependabot, whose read-only token cannot label', () => {
    expect(job.if).toContain('github.event.pull_request.head.repo.full_name == github.repository')
    expect(job.if).toContain("github.actor != 'dependabot[bot]'")
  })
})

describe('issue-fix-summary.yml', () => {
  const workflow = load('issue-fix-summary.yml')
  const job = workflow.jobs.summarize
  const checkout = job.steps.find((step) => String(step.uses).startsWith('actions/checkout@'))

  it('runs once a pull request into main is merged', () => {
    expect(workflow.on.pull_request).toEqual({ types: ['closed'], branches: ['main'] })
    expect(job.if).toBe('github.event.pull_request.merged == true')
  })

  it('checks out only the base branch scripts, without keeping the token', () => {
    expect(checkout.with).toEqual({
      ref: '${{ github.event.pull_request.base.ref }}',
      'sparse-checkout': '.github/scripts',
      'persist-credentials': false,
    })
  })

  it('asks only for the token rights its comment needs', () => {
    expect(workflow.permissions).toEqual({ contents: 'read', issues: 'write' })
  })
})
