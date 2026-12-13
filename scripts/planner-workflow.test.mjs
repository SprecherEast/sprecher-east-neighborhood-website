/**
 * What each job of the Planner Board workflow may write (#1435): the job that moves a card holds the
 * two writes it needs and nothing more, and the job that only reports holds none. Test first.
 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'
import { START_NOTE, TRUSTED_ASSOCIATIONS } from '../.github/scripts/pr-body.mjs'

const TRUSTED = `contains(fromJSON('["OWNER","MEMBER","COLLABORATOR"]'), github.event.comment.author_association)`

const workflow = readFileSync(
  new URL('../.github/workflows/planner-board.yml', import.meta.url),
  'utf8',
)

/** The text of one top-level job. */
const job = (name) => {
  const start = workflow.indexOf(`\n  ${name}:\n`)
  const rest = workflow.slice(start + 1)
  const next = rest.slice(1).search(/\n {2}[a-z-]+:\n/)
  return next === -1 ? rest : rest.slice(0, next + 1)
}
const permissions = (text) =>
  Object.fromEntries([...text.matchAll(/permission-([a-z-]+): (\w+)/g)].map((m) => [m[1], m[2]]))

describe('the Planner Board workflow', () => {
  it('lets the job that moves a card write issues (the comment) and organization projects (the card)', () => {
    expect(permissions(job('board'))).toEqual({ issues: 'write', 'organization-projects': 'write' })
  })

  it('keeps the report job read-only', () => {
    expect(permissions(job('report'))).toEqual({ issues: 'read', 'organization-projects': 'read' })
  })

  it('reads the workflow-level token as contents: read only', () => {
    expect(workflow).toMatch(/^permissions:\n {2}contents: read\n/m)
  })

  it('no longer passes the label name, which the rule does not need', () => {
    expect(workflow).not.toContain('github.event.label.name')
  })

  it('shares the checkout of the planner scripts between the jobs through one anchor', () => {
    expect(workflow.match(/sparse-checkout: \|/g)).toHaveLength(1)
    expect(workflow).toMatch(/- &checkout\b/)
    expect(workflow).toMatch(/- \*checkout\b/)
  })

  it('checks out the facts module and the scripts it imports', () => {
    expect(workflow).toContain('/scripts/')
    expect(workflow).toContain('/.github/scripts/')
    expect(workflow).toContain('/.github/label-policy.json')
  })
})

describe('pull requests (#1959)', () => {
  it('skips the job that moves a card when the event is for a pull request, such as one that was milestoned, which has no card', () => {
    const condition = job('board').match(/\n {4}if: (.*)\n/)[1]
    expect(condition).toContain('!github.event.issue.pull_request')
  })

  it("runs on a new start note by the repository's people, and on no other comment (#1969)", () => {
    expect(workflow).toMatch(/\n {2}issue_comment:\n {4}types: \[created\]\n/)
    const condition = job('board').match(/\n {4}if: (.*)\n/)[1]
    expect(condition).toContain(
      `(github.event_name != 'issue_comment' || (startsWith(github.event.comment.body, '${START_NOTE}') && ${TRUSTED}))`,
    )
  })

  it('gives every other comment a group of its own, so it never replaces a waiting run (#1969)', () => {
    const group = workflow.match(/\n {2}group: (.*)\n/)[1]
    expect(group).toContain(
      `github.event_name == 'issue_comment' && !(startsWith(github.event.comment.body, '${START_NOTE}') && ${TRUSTED}) && format('-c{0}', github.run_id)`,
    )
  })

  it('trusts the same people as the PR gate and the status rule (#1969)', () => {
    const listed = JSON.parse(TRUSTED.match(/fromJSON\('(.*)'\)/)[1])
    expect(listed.sort()).toEqual([...TRUSTED_ASSOCIATIONS].sort())
  })

  it('still runs the job for an issue event and for a manual run', () => {
    const condition = job('board').match(/\n {4}if: (.*)\n/)[1]
    expect(condition).toContain("github.event_name != 'workflow_dispatch'")
    expect(condition).toContain("inputs.issue != ''")
  })
})

describe('one run at a time for an issue', () => {
  it('puts every run for one issue in one concurrency group, so two runs never post two comments', () => {
    const group = workflow.match(/concurrency:\n {2}group: (.*)\n/)[1]
    expect(group).not.toMatch(/github\.workflow|state/)
    expect(group).toContain('github.event.issue.number')
  })

  it('gives a manual run its own group, so an event for the same issue never cancels the owner confirming a card', () => {
    const group = workflow.match(/concurrency:\n {2}group: (.*)\n/)[1]
    expect(group).toMatch(/workflow_dispatch[^}]*-manual/)
    expect(workflow).toMatch(/cancel-in-progress: false/)
  })

  it('describes what the job writes now: a comment on every move and every held move, and held backward moves', () => {
    const header = workflow.slice(0, workflow.indexOf('\non:'))
    expect(header).toMatch(/every move/i)
    expect(header).toMatch(/held/i)
    expect(header).not.toMatch(/do not make/i)
  })

  it('says the job deletes its own extra comment, and only that', () => {
    const header = workflow.slice(0, workflow.indexOf('\non:'))
    expect(header).toMatch(/deletes only its own marked/i)
    expect(header).toMatch(/keeping the oldest/i)
  })

  it('tells both jobs the app name, so the planner finds its own comment and no other', () => {
    expect(
      workflow.match(/PLANNER_APP_SLUG: \$\{\{ steps\.app\.outputs\.app-slug \}\}/g),
    ).toHaveLength(2)
  })
})
