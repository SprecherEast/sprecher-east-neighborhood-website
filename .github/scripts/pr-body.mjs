/**
 * Reads a pull request description: the one parser for the `PR Policy` and `Issue Fix Summary`
 * workflows and the knowledge-sync check (#716), so comments, sections and linked issues are
 * read in one place. The issue check and Issue Labels read issue bodies through the same
 * heading reader (`issue-form.mjs`), and the issue-plan reading of labels and milestone is shared
 * with the PR gate.
 */

/**
 * The description without its HTML comments (the template's instructions). A comment that is
 * never closed hides the rest, as Markdown renders it. Removing one comment can join the halves
 * of another (`<!<!-- x -->-- y -->`), so it repeats until nothing changes and no `<!--` is left
 * for a reader to treat as hidden text.
 */
export function withoutComments(body) {
  let text = (body ?? '').replace(/\r\n?/g, '\n')
  for (let previous = null; previous !== text;) {
    previous = text
    text = text.replace(/<!--[\s\S]*?(?:-->|$)/g, '')
  }
  return text
}

/**
 * Every heading of a body in order, as `{ title, text }` with the title lower-cased and the text
 * untrimmed, comments removed. The one reader of headings: the PR template's are level 2 (the
 * default), issue forms' are level 3 (`issue-form.mjs`).
 */
export function headingBlocks(body, { minLevel = 2, maxLevel = 2 } = {}) {
  return withoutComments(body)
    .split(new RegExp(`^#{${minLevel},${maxLevel}}\\s+`, 'm'))
    .slice(1)
    .map((part) => {
      const newline = part.indexOf('\n')
      return {
        title: (newline === -1 ? part : part.slice(0, newline)).trim().toLowerCase(),
        text: newline === -1 ? '' : part.slice(newline + 1),
      }
    })
}

/** The sections of a description: each `## Heading`, lower-cased, mapped to the text under it. */
export function sectionsOf(body) {
  return Object.fromEntries(headingBlocks(body).map(({ title, text }) => [title, text]))
}

/** The prefix of a priority label (`priority: high`). */
export const PRIORITY_PREFIX = 'priority: '

/**
 * The issues a description links: `closes` for "Closes/Fixes/Resolves #N", `partOf` for
 * "Part of #N" (an issue that also closes isn't listed again). Links inside comments don't count.
 */
export function linkedIssues(body) {
  const text = withoutComments(body)
  const numbers = (re) => [...new Set([...text.matchAll(re)].map((match) => Number(match[1])))]
  const closes = numbers(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)\b/gi)
  const partOf = numbers(/\bpart of:?\s+#(\d+)\b/gi).filter((number) => !closes.includes(number))
  return { closes, partOf }
}

/**
 * The PR gate's rules (#970). Every failure starts with a stable ID, so it can be counted and the
 * next attempt knows which rule to fix: PR-CLOSES, PR-LINKED, PR-LABELS, PR-ASSIGNED,
 * PR-MILESTONE, PR-STARTED, PR-BRANCH, PR-GROOMED, PR-SECTIONS, PR-SELF-REVIEW, PR-KNOWLEDGE and
 * PR-E2E.
 */
export function ruleMessage(id, text) {
  return `${id}: ${text}`
}

/**
 * The one-line fix for each rule ID of the gate: the list the filing checklist
 * (docs/process/filing-checklist.md, #971) is generated from. A test finds every ID the gate can
 * report in its source and fails when one has no entry here.
 */
export const PR_RULE_FIXES = {
  'PR-CLOSES':
    'Put `Closes #N` in the description for the one issue the PR finishes; never `Part of #N`.',
  'PR-LINKED': 'Check the number after `Closes`, so the issue shows the PR on its timeline.',
  'PR-LABELS': 'The closed issue needs one type, at least one area and one priority label.',
  'PR-ASSIGNED':
    'Assign the closed issue, after its start note; assigning alone does not start it (see PR-STARTED).',
  'PR-MILESTONE': 'Give the closed issue a milestone (Backlog until planned); an epic is optional.',
  'PR-STARTED':
    'Before the first commit, post a start note on the closed issue: a comment that starts `### [STEP]`, with a `Branch:` line naming your branch in backticks.',
  'PR-BRANCH':
    'Name the branch `agent/<role-tag>/<issue>-<short-description>` (a person: `<name>/<issue>-<short-description>`); a `claude/` branch the platform assigned also passes.',
  'PR-GROOMED':
    'Groom the closed issue until it has no `needs grooming` label, then edit the PR description to re-run the check.',
  'PR-SECTIONS': 'Fill in every section of the PR template, each with 10+ characters.',
  'PR-SELF-REVIEW':
    'Under "Self-review" write a line for Reuse, Quality, Efficiency, Guidelines and Visual.',
  'PR-KNOWLEDGE':
    'Change the note that describes the behavior, or write `Behavior change: none` with a reason of 20+ characters.',
  'PR-E2E': 'Give an `End-to-end exemption:` reason of 20+ characters, or write `none` or `run`.',
}

/** PR-CLOSES: the description closes exactly one issue; "Part of" no longer counts. */
export function closeProblems({ closes, partOf }) {
  if (partOf.length > 0)
    return [
      ruleMessage(
        'PR-CLOSES',
        'Replace "Part of #N" with "Closes #N" for the one issue this PR finishes (split bigger work into sub-issues).',
      ),
    ]
  if (closes.length === 0)
    return [ruleMessage('PR-CLOSES', 'Add "Closes #N" for the issue this PR addresses.')]
  if (closes.length > 1)
    return [
      ruleMessage(
        'PR-CLOSES',
        'Close exactly one issue: keep one "Closes #N" and give the rest their own PRs.',
      ),
    ]
  return []
}

/** The names of an issue's labels, whether the API gave label objects or plain strings. */
export function labelNames(issue) {
  return (issue.labels ?? []).map((label) => (typeof label === 'string' ? label : label.name))
}

/**
 * What an issue has of the plan's labels and milestone: the one reading both gates (`PR Policy`
 * and `Issue Policy`) use, each with its own IDs and wording. `types` and `priorities` are counts
 * so a gate can ask for exactly one or at least one. The PR gate takes one or more priority
 * labels, since a pull request is not worth blocking over a second one; the issue check asks for
 * exactly one, because two priorities is a ranking nobody can read.
 */
export function planGaps(issue, policy) {
  const labels = labelNames(issue)
  return {
    types: labels.filter((label) => policy.types.includes(label)).length,
    hasArea: labels.some((label) => policy.areas.includes(label)),
    priorities: labels.filter((label) => label.startsWith(PRIORITY_PREFIX)).length,
    hasMilestone: Boolean(issue.milestone),
  }
}

/** PR-LABELS, PR-ASSIGNED and PR-MILESTONE: what the closed issue needs (an epic is optional). */
export function issueProblems(number, issue, policy) {
  const gaps = planGaps(issue, policy)
  const problems = []
  if (gaps.types !== 1)
    problems.push(
      ruleMessage(
        'PR-LABELS',
        `Give issue #${number} exactly one type label (${policy.types.join(', ')}); it has ${gaps.types}.`,
      ),
    )
  if (!gaps.hasArea)
    problems.push(
      ruleMessage(
        'PR-LABELS',
        `Give issue #${number} at least one area label (${policy.areas.join(', ')}).`,
      ),
    )
  if (gaps.priorities === 0)
    problems.push(
      ruleMessage(
        'PR-LABELS',
        `Give issue #${number} a priority label (priority: high / medium / low).`,
      ),
    )
  if (!issue.assignees?.length)
    problems.push(
      ruleMessage(
        'PR-ASSIGNED',
        `Assign issue #${number}, after its start note (assigning alone does not start it).`,
      ),
    )
  if (!gaps.hasMilestone)
    problems.push(
      ruleMessage(
        'PR-MILESTONE',
        `Give issue #${number} a milestone (Backlog if it is not planned yet).`,
      ),
    )
  return problems
}

/**
 * How a start note begins. The planner workflow starts a run on a comment that begins with this
 * (`startsWith` in planner-board.yml, which ignores case), and the reader matches it as written, so
 * every note the reader counts starts a run (#1969).
 */
export const START_NOTE = '### [STEP]'

/**
 * Who can write to the repository: only their comments and pull requests count as work, for the
 * planner's status rule and for PR-STARTED alike (#1969).
 */
export const TRUSTED_ASSOCIATIONS = Object.freeze(new Set(['OWNER', 'MEMBER', 'COLLABORATOR']))

/** Whether a comment, from the REST or the GraphQL API, was written by the repository's people. */
export const byRepositoryPeople = (node) =>
  TRUSTED_ASSOCIATIONS.has(node?.author_association ?? node?.authorAssociation)

/**
 * The branches the start notes of an issue name, oldest first: each comment that starts
 * `### [STEP]` and has a `Branch:` line with a plain branch name in backticks. The one reader of a
 * start note: the PR gate (PR-STARTED) and the planner's status rule (`claimBranch`) both use it.
 */
export function startNoteBranches(comments) {
  const branches = []
  for (const { body } of comments) {
    if (!(body ?? '').startsWith(START_NOTE)) continue
    const match = /\bBranch\b[:*\s]*`([A-Za-z0-9._/-]+)`/i.exec(body)
    if (match) branches.push(match[1])
  }
  return branches
}

/**
 * PR-STARTED (#1969): the closed issue has a start note naming this PR's branch, posted by someone
 * who can write to the repository (the planner counts no other), so the board shows the work as
 * started from its first commit. `comments` are the issue's comments.
 */
export function startedProblems(number, comments, branch) {
  if (startNoteBranches(comments.filter(byRepositoryPeople)).includes(branch)) return []
  return [
    ruleMessage(
      'PR-STARTED',
      `Issue #${number} has no start note naming this branch: post a comment that starts "### [STEP]" with the line Branch: \`${branch}\`, then edit the PR description to re-run.`,
    ),
  ]
}

/**
 * The branch naming pattern of `change-workflow` §2, `agent/<role-tag>/<issue>-<description>`: the
 * one definition, which the planner's status rule reads too (`issueOfBranch`). The documented role
 * tags are capitalised (`C-Builder`), so either case is read.
 */
export const AGENT_BRANCH = /^agent\/[A-Za-z0-9-]+\/(\d+)-[A-Za-z0-9._-]+$/
/** A person's branch, `<name>/<issue>-<description>`; `agent` is not a person's name. */
const PERSON_BRANCH = /^(?!agent\/)[A-Za-z0-9._-]+\/(\d+)-[A-Za-z0-9._-]+$/

/** The issue a branch of the agent pattern works on, or null. */
export function issueOfBranch(name) {
  const match = AGENT_BRANCH.exec(name)
  return match ? Number(match[1]) : null
}
/** A branch the Claude platform assigns a cloud session; the start note names it instead. */
const PLATFORM_BRANCH = /^claude\/[A-Za-z0-9._/-]+$/

/**
 * PR-BRANCH (#1969): the branch is `agent/<role-tag>/<issue>-<description>` or
 * `<name>/<issue>-<description>` for the issue the PR closes, or a platform-assigned `claude/`
 * branch, which only a start note can tie to an issue.
 */
export function branchProblems(number, branch) {
  if (PLATFORM_BRANCH.test(branch)) return []
  const match = AGENT_BRANCH.exec(branch) ?? PERSON_BRANCH.exec(branch)
  if (match && Number(match[1]) === number) return []
  return [
    ruleMessage(
      'PR-BRANCH',
      `Branch "${branch}" does not follow the pattern for issue #${number}: agent/<role-tag>/${number}-<short-description> (a person: <name>/${number}-<short-description>). Push the work to such a branch and open the PR from it.`,
    ),
  ]
}

/** The label the issue check (issue-policy.mjs) puts on an issue that misses a Definition of Ready rule. */
export const GROOMING_LABEL = 'needs grooming'

/**
 * PR-GROOMED (#984): the closed issue does not carry the `needs grooming` label. It reads the labels
 * of the issue as fetched when the check runs; the issue check removes the label once the issue is
 * groomed, but nothing re-runs this gate then, so the message says to edit the description.
 */
export function groomedProblems(number, issue) {
  if (!labelNames(issue).includes(GROOMING_LABEL)) return []
  return [
    ruleMessage(
      'PR-GROOMED',
      `Issue #${number} still has the "${GROOMING_LABEL}" label; groom it (the issue check then removes the label), then edit the PR description to re-run this check.`,
    ),
  ]
}

/** PR-LINKED: the issue's timeline shows this PR, so the link works from both sides. */
export function timelineShowsPr(events, prNumber) {
  // A `connected` event (a manual link) carries no `source` in the REST timeline, so only the
  // cross-reference a closing keyword creates can name this PR
  return events.some(
    (event) =>
      event.event === 'cross-referenced' &&
      event.source?.issue?.pull_request &&
      event.source.issue.number === prNumber,
  )
}

/** The ID in front of each problem another check reports (PR-KNOWLEDGE, PR-E2E). */
export function withRuleId(id, problems) {
  return problems.map((problem) => ruleMessage(id, problem))
}

/** Dependabot pull requests are exempt from the issue and description rules (AGENTS.md). */
export function isDependabot(pr) {
  return pr.user.login === 'dependabot[bot]'
}

/** PR-CLOSES: the number after "Closes" must be an issue that exists (`issue` is null if not). */
export function lookupProblems(number, issue) {
  if (!issue)
    return [ruleMessage('PR-CLOSES', `#${number} was not found; close an issue that exists.`)]
  if (issue.pull_request)
    return [
      ruleMessage(
        'PR-CLOSES',
        `#${number} is a pull request, not an issue; close the issue instead.`,
      ),
    ]
  return []
}

const SECTION_NAMES = [
  'What changed',
  'Why',
  'How',
  'How to test',
  'Risk & rollback',
  'Self-review',
]
const SELF_REVIEW_ITEMS = ['Reuse', 'Quality', 'Efficiency', 'Guidelines', 'Visual']

/** PR-SECTIONS and PR-SELF-REVIEW: every template section is filled in. */
export function descriptionProblems(body) {
  const sections = sectionsOf(body)
  const problems = []
  for (const name of SECTION_NAMES) {
    const text = (sections[name.toLowerCase()] || '').replace(/^\s*\d+\.\s*$/gm, '').trim()
    if (text.length < 10)
      problems.push(
        ruleMessage('PR-SECTIONS', `Fill in the "## ${name}" section of the PR description.`),
      )
  }
  // The self-review (docs/guidelines/guard-rails.md, rule 6) says something about each item
  const selfReview = sections['self-review'] || ''
  for (const item of SELF_REVIEW_ITEMS) {
    const line = selfReview
      .split('\n')
      .find((l) => new RegExp(`^\\s*[-*]\\s*\\**${item}\\**\\s*:`, 'i').test(l))
    const answer = (line || '').replace(/^[^:]*:/, '').trim()
    if (answer.length < 10)
      problems.push(
        ruleMessage(
          'PR-SELF-REVIEW',
          `Write a line "- ${item}: what you checked and fixed" (10+ characters) under "## Self-review".`,
        ),
      )
  }
  return problems
}
