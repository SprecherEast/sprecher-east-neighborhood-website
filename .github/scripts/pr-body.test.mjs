import { describe, expect, it } from 'vitest'

import {
  closeProblems,
  headingBlocks,
  descriptionProblems,
  groomedProblems,
  GROOMING_LABEL,
  issueProblems,
  linkedIssues,
  isDependabot,
  labelNames,
  lookupProblems,
  planGaps,
  PRIORITY_PREFIX,
  ruleMessage,
  branchProblems,
  sectionsOf,
  START_NOTE,
  startedProblems,
  startNoteBranches,
  timelineShowsPr,
  withoutComments,
  withRuleId,
} from './pr-body.mjs'

describe('withoutComments', () => {
  it('removes HTML comments, also across lines', () => {
    expect(withoutComments('a<!-- x\ny -->b')).toBe('ab')
  })

  it('leaves no comment marker behind when removal joins two halves of one', () => {
    expect(withoutComments('<!<!-- x -->-- Behavior change: none -->')).toBe('')
    expect(withoutComments('<!-<!-- a -->- b -->ok')).toBe('ok')
  })

  it('drops everything after a comment that is never closed', () => {
    expect(withoutComments('keep\n<!-- Behavior change: none and a long reason')).toBe('keep\n')
  })

  it('reads a CRLF body like an LF one', () => {
    expect(withoutComments('a\r\n<!-- x\r\ny -->b')).toBe('a\nb')
    expect(sectionsOf('## Why\r\nBecause\r\n').why).toBe('Because\n')
  })

  it('treats a missing body as empty', () => {
    expect(withoutComments(null)).toBe('')
  })
})

describe('sectionsOf', () => {
  it('maps each lower-cased heading to its text', () => {
    const sections = sectionsOf('Closes #1\n\n## What changed\nA\n\n## Risk & rollback\nB\n')
    expect(sections['what changed'].trim()).toBe('A')
    expect(sections['risk & rollback'].trim()).toBe('B')
  })

  it('gives an empty section for a heading with no text', () => {
    expect(sectionsOf('## Why')).toEqual({ why: '' })
  })

  it('ignores text before the first heading', () => {
    expect(sectionsOf('Closes #1')).toEqual({})
  })
})

describe('linkedIssues', () => {
  it('reads Closes, Fixes and Resolves forms as closing', () => {
    const body = 'Closes #1\nfixes: #2\nResolved #3'
    expect(linkedIssues(body).closes).toEqual([1, 2, 3])
  })

  it('reads "Part of" as progress, unless the same issue is also closed', () => {
    expect(linkedIssues('Part of #4\nCloses #5\nPart of #5')).toEqual({ closes: [5], partOf: [4] })
  })

  it('lists each issue once and ignores links inside comments', () => {
    expect(linkedIssues('Closes #1 Closes #1 <!-- Closes #9 -->').closes).toEqual([1])
  })

  it('finds nothing in a body with no link', () => {
    expect(linkedIssues(undefined)).toEqual({ closes: [], partOf: [] })
  })
})

const policy = { types: ['bug', 'enhancement', 'process'], areas: ['ci', 'frontend'] }
const goodIssue = {
  labels: [{ name: 'process' }, { name: 'ci' }, { name: 'priority: high' }],
  assignees: [{ login: 'someone' }],
  milestone: { title: 'Backlog' },
}

describe('ruleMessage', () => {
  it('starts every message with its stable ID', () => {
    expect(ruleMessage('PR-CLOSES', 'Add "Closes #N".')).toBe('PR-CLOSES: Add "Closes #N".')
  })
})

describe('withRuleId', () => {
  it('puts the ID in front of each problem, for PR-KNOWLEDGE and PR-E2E alike', () => {
    expect(withRuleId('PR-KNOWLEDGE', ['Update the note.', 'Say why.'])).toEqual([
      'PR-KNOWLEDGE: Update the note.',
      'PR-KNOWLEDGE: Say why.',
    ])
    expect(withRuleId('PR-E2E', ['Give a reason.'])).toEqual(['PR-E2E: Give a reason.'])
  })

  it('gives nothing for no problems', () => {
    expect(withRuleId('PR-E2E', [])).toEqual([])
  })
})

describe('isDependabot', () => {
  it('exempts the Dependabot account only', () => {
    expect(isDependabot({ user: { login: 'dependabot[bot]' } })).toBe(true)
    expect(isDependabot({ user: { login: 'someone' } })).toBe(false)
    expect(isDependabot({ user: { login: 'dependabot-lookalike' } })).toBe(false)
  })
})

describe('lookupProblems', () => {
  it('passes a real issue', () => {
    expect(lookupProblems(7, goodIssue)).toEqual([])
  })

  it('fails PR-CLOSES for an issue that was not found', () => {
    expect(lookupProblems(7, null)).toEqual([expect.stringMatching(/^PR-CLOSES: #7 was not found/)])
  })

  it('fails PR-CLOSES when the number is a pull request', () => {
    expect(lookupProblems(7, { ...goodIssue, pull_request: {} })).toEqual([
      expect.stringMatching(/^PR-CLOSES: #7 is a pull request/),
    ])
  })
})

describe('closeProblems', () => {
  it('passes one closing link', () => {
    expect(closeProblems({ closes: [7], partOf: [] })).toEqual([])
  })

  it('fails PR-CLOSES with no link at all', () => {
    expect(closeProblems({ closes: [], partOf: [] })).toEqual([
      expect.stringMatching(/^PR-CLOSES: /),
    ])
  })

  it('fails PR-CLOSES for "Part of", even next to a closing link', () => {
    expect(closeProblems({ closes: [], partOf: [7] })[0]).toMatch(/^PR-CLOSES: .*Part of/)
    expect(closeProblems({ closes: [8], partOf: [7] })[0]).toMatch(/^PR-CLOSES: .*Part of/)
  })

  it('fails PR-CLOSES when a PR closes more than one issue', () => {
    expect(closeProblems({ closes: [7, 8], partOf: [] })[0]).toMatch(/^PR-CLOSES: .*exactly one/)
  })
})

describe('issueProblems', () => {
  const labels = (names) => ({ ...goodIssue, labels: names.map((name) => ({ name })) })

  it('passes an issue with labels, an assignee and a milestone, and needs no epic', () => {
    expect(issueProblems(7, goodIssue, policy)).toEqual([])
  })

  it('fails PR-ASSIGNED without an assignee', () => {
    expect(issueProblems(7, { ...goodIssue, assignees: [] }, policy)).toEqual([
      expect.stringMatching(/^PR-ASSIGNED: .*#7/),
    ])
  })

  it('fails PR-MILESTONE without a milestone', () => {
    expect(issueProblems(7, { ...goodIssue, milestone: null }, policy)).toEqual([
      expect.stringMatching(/^PR-MILESTONE: .*#7/),
    ])
  })

  it('fails PR-LABELS for a missing or doubled type, area or priority', () => {
    expect(issueProblems(7, labels(['ci', 'priority: low']), policy)).toEqual([
      expect.stringMatching(/^PR-LABELS: .*type/),
    ])
    expect(issueProblems(7, labels(['bug', 'process', 'ci', 'priority: low']), policy)).toEqual([
      expect.stringMatching(/^PR-LABELS: .*type/),
    ])
    expect(issueProblems(7, labels(['bug', 'priority: low']), policy)).toEqual([
      expect.stringMatching(/^PR-LABELS: .*area/),
    ])
    expect(issueProblems(7, labels(['bug', 'ci']), policy)).toEqual([
      expect.stringMatching(/^PR-LABELS: .*priority/),
    ])
  })

  it('accepts labels given as plain strings', () => {
    expect(
      issueProblems(7, { ...goodIssue, labels: ['bug', 'ci', 'priority: low'] }, policy),
    ).toEqual([])
  })

  it('reports every broken rule, each with its own ID', () => {
    const broken = { labels: [], assignees: [], milestone: null }
    const ids = issueProblems(7, broken, policy).map((message) => message.split(':')[0])
    expect(ids).toEqual(['PR-LABELS', 'PR-LABELS', 'PR-LABELS', 'PR-ASSIGNED', 'PR-MILESTONE'])
  })
})

describe('groomedProblems', () => {
  const flagged = { ...goodIssue, labels: [...goodIssue.labels, { name: GROOMING_LABEL }] }

  it('passes an issue without the needs grooming label', () => {
    expect(groomedProblems(7, goodIssue)).toEqual([])
  })

  it('fails PR-GROOMED while the issue carries the label, naming the issue', () => {
    expect(groomedProblems(7, flagged)).toEqual([expect.stringMatching(/^PR-GROOMED: .*#7/)])
  })

  it('tells the author to groom, then edit the PR description to re-run the check', () => {
    const [message] = groomedProblems(7, flagged)
    expect(message).toMatch(/groom/i)
    expect(message).toMatch(/edit the PR description/i)
  })

  it('reads the labels it is given, so a label the issue check removed passes on the next run', () => {
    expect(groomedProblems(7, flagged)).toHaveLength(1)
    expect(groomedProblems(7, { ...flagged, labels: goodIssue.labels })).toEqual([])
  })

  it('reads labels given as plain strings', () => {
    expect(groomedProblems(7, { labels: ['bug', GROOMING_LABEL] })).toHaveLength(1)
    expect(groomedProblems(7, { labels: ['bug'] })).toEqual([])
  })

  it('is separate from issueProblems, which does not read the label', () => {
    expect(issueProblems(7, flagged, policy)).toEqual([])
  })
})

describe('timelineShowsPr', () => {
  const crossReference = (number, isPr = true) => ({
    event: 'cross-referenced',
    source: { issue: { number, ...(isPr ? { pull_request: {} } : {}) } },
  })

  it('finds the PR as a cross-reference on the issue timeline', () => {
    expect(timelineShowsPr([{ event: 'labeled' }, crossReference(12)], 12)).toBe(true)
  })

  it('ignores a connected event, which carries no source in the REST timeline', () => {
    expect(timelineShowsPr([{ event: 'connected', actor: { login: 'someone' } }], 12)).toBe(false)
  })

  it('does not count another PR, or an issue that has the same number', () => {
    expect(timelineShowsPr([crossReference(13)], 12)).toBe(false)
    expect(timelineShowsPr([crossReference(12, false)], 12)).toBe(false)
    expect(timelineShowsPr([], 12)).toBe(false)
  })
})

describe('descriptionProblems', () => {
  const filled = [
    'Closes #1',
    ...['What changed', 'Why', 'How', 'How to test', 'Risk & rollback'].map(
      (name) => `## ${name}\nSomething long enough`,
    ),
    '## Self-review',
    ...['Reuse', 'Quality', 'Efficiency', 'Guidelines', 'Visual'].map(
      (item) => `- ${item}: checked and fixed it`,
    ),
  ].join('\n')

  it('passes a filled-in description', () => {
    expect(descriptionProblems(filled)).toEqual([])
  })

  it('fails PR-SECTIONS for an empty section; a numbered placeholder counts as empty', () => {
    const body = filled.replace('## Why\nSomething long enough', '## Why\n1.\n')
    expect(descriptionProblems(body)).toEqual([expect.stringMatching(/^PR-SECTIONS: .*"## Why"/)])
  })

  it('fails PR-SELF-REVIEW for an item with no answer', () => {
    const body = filled.replace('- Visual: checked and fixed it', '- Visual:')
    expect(descriptionProblems(body)).toEqual([expect.stringMatching(/^PR-SELF-REVIEW: .*Visual/)])
  })
})

describe('headingBlocks', () => {
  const body = '## Two\na\n### Three\nb\n#### Four\nc\n##### Five\nd\n'

  it('reads only second-level headings by default, as the PR gate always has', () => {
    expect(headingBlocks(body).map((block) => block.title)).toEqual(['two'])
    expect(sectionsOf(body).two).toContain('### Three')
  })

  it('reads a wider range of levels in order when asked', () => {
    const blocks = headingBlocks(body, { minLevel: 2, maxLevel: 4 })
    expect(blocks.map((block) => block.title)).toEqual(['two', 'three', 'four'])
    expect(blocks[1].text).toBe('b\n')
  })

  it('reads a single level', () => {
    expect(headingBlocks(body, { minLevel: 3, maxLevel: 3 }).map((b) => b.title)).toEqual(['three'])
  })
})

describe('labelNames', () => {
  it('reads label objects and plain strings, and a missing list', () => {
    expect(labelNames({ labels: [{ name: 'bug' }, 'ci'] })).toEqual(['bug', 'ci'])
    expect(labelNames({})).toEqual([])
  })
})

describe('planGaps', () => {
  it('counts the type and priority labels and reports area and milestone', () => {
    expect(planGaps(goodIssue, policy)).toEqual({
      types: 1,
      hasArea: true,
      priorities: 1,
      hasMilestone: true,
    })
    expect(
      planGaps({ labels: ['bug', 'process', 'priority: low', 'priority: high'] }, policy),
    ).toEqual({ types: 2, hasArea: false, priorities: 2, hasMilestone: false })
  })

  it('leaves the PR gate accepting more than one priority label, which only the issue check flags', () => {
    const two = { ...goodIssue, labels: ['bug', 'ci', 'priority: low', 'priority: high'] }
    expect(issueProblems(7, { ...two, assignees: [{ login: 'a' }] }, policy)).toEqual([])
  })
})

describe('PRIORITY_PREFIX', () => {
  it('is the start of every priority label, with its space', () => {
    expect(PRIORITY_PREFIX).toBe('priority: ')
  })
})

describe('startNoteBranches', () => {
  const note = (body) => ({ body })
  it('reads the branch of each start note, oldest first', () => {
    expect(
      startNoteBranches([
        note('### [STEP] Claimed\n\nBranch: `agent/E-Ops/9-a`, from main.'),
        note('Just a remark naming `agent/E-Ops/9-b`'),
        note('### [STEP] Moved\n\n**Branch:** `claude/project-thread-x`'),
      ]),
    ).toEqual(['agent/E-Ops/9-a', 'claude/project-thread-x'])
  })

  it('ignores a start note with no plain branch name, and a body that is missing', () => {
    expect(
      startNoteBranches([
        note('### [STEP] Claimed\n\nBranch: `two words`'),
        note('### [STEP] Claimed, no branch line'),
        {},
      ]),
    ).toEqual([])
  })
})

describe('startedProblems (PR-STARTED)', () => {
  const comments = [
    { body: '### [STEP] Claimed\n\nBranch: `agent/C-Builder/7-x`', author_association: 'OWNER' },
  ]
  it('passes when a start note names the PR branch', () => {
    expect(startedProblems(7, comments, 'agent/C-Builder/7-x')).toEqual([])
  })

  it('fails when no start note names the PR branch, and says how to fix it', () => {
    const [problem] = startedProblems(7, comments, 'agent/C-Builder/7-y')
    expect(problem).toMatch(/^PR-STARTED: Issue #7 has no start note naming this branch/)
    expect(problem).toContain('`agent/C-Builder/7-y`')
    expect(startedProblems(7, [], 'claude/project-thread-x')[0]).toMatch(/^PR-STARTED/)
  })

  it('does not count assignment or a branch named outside a start note', () => {
    const remark = [{ body: 'Working on it in `agent/C-Builder/7-x`', author_association: 'OWNER' }]
    expect(startedProblems(7, remark, 'agent/C-Builder/7-x')[0]).toMatch(/^PR-STARTED/)
  })

  it("counts only a start note by the repository's people, as the planner does", () => {
    const outsider = [{ ...comments[0], author_association: 'NONE' }]
    expect(startedProblems(7, outsider, 'agent/C-Builder/7-x')[0]).toMatch(/^PR-STARTED/)
    const graphql = [{ body: comments[0].body, authorAssociation: 'MEMBER' }]
    expect(startedProblems(7, graphql, 'agent/C-Builder/7-x')).toEqual([])
  })

  it("reads only a note that starts exactly as the planner workflow's trigger does", () => {
    const loose = [{ ...comments[0], body: '###[STEP] Claimed\n\nBranch: `agent/C-Builder/7-x`' }]
    expect(startedProblems(7, loose, 'agent/C-Builder/7-x')[0]).toMatch(/^PR-STARTED/)
    expect(START_NOTE).toBe('### [STEP]')
  })
})

describe('branchProblems (PR-BRANCH)', () => {
  it('passes the documented patterns for the closed issue, and a platform-assigned branch', () => {
    for (const branch of [
      'agent/C-Builder/123-date-badge',
      'agent/worker/123-x',
      'amine/123-fix',
      'claude/project-thread-pp51sa',
    ]) {
      expect(branchProblems(123, branch), branch).toEqual([])
    }
  })

  it('fails a branch with no issue number, the wrong one, or another shape', () => {
    for (const branch of [
      'roadmap-plan-source-123',
      '123-generated-counts',
      'agent/C-Builder/124-other-issue',
      'agent/C-Builder/x-123',
      'agent/123-not-a-person',
      'feature/fix',
    ]) {
      const [problem] = branchProblems(123, branch)
      expect(problem, branch).toMatch(
        /^PR-BRANCH: Branch ".+" does not follow the pattern for issue #123/,
      )
    }
  })
})
