/**
 * The size limits from sources for what an agent loads, in one place with no packages, so the check
 * (`agent-context.mjs`) and the tests enforce the same numbers the guideline states
 * (docs/guidelines/writing-rules.md, #1622). Each is the figure a source publishes (the character cap) or recommends (the line and token figures), not ours; our
 * own ceiling for the first layer is `BUDGET_TOKENS` in `agent-context.mjs`. Check the sources for
 * the current figures before changing one here.
 */

export const SOURCES = {
  memory: 'https://code.claude.com/docs/en/memory',
  skills: 'https://agentskills.io/specification',
  skillsOverview: 'https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview',
  skillsBestPractices:
    'https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices',
  agentsMd: 'https://agents.md',
}

export const LIMITS = {
  /** Lines in a file loaded at the start of every session (memory documentation). */
  alwaysLoadedLines: 200,
  /** Characters in a rule that loads on demand; the figure for the smaller context window (memory documentation). */
  ruleFileCharacters: 40000,
  /** Lines in a skill's main file (Agent Skills specification). */
  skillLines: 500,
  /** Tokens in a skill's main file (Agent Skills specification). */
  skillTokens: 5000,
}

const lineCount = (text) => text.replace(/\n$/, '').split('\n').length

/**
 * What breaks a published limit, as messages. `rules` and `skills` are Maps of path to text,
 * `startup` the files loaded at session start with their line counts, and `countTokens` the
 * approximate counter.
 */
export function limitProblems({ rules, skills, startup, countTokens }) {
  const problems = []
  for (const [file, text] of rules) {
    if (text.length > LIMITS.ruleFileCharacters) {
      problems.push(
        `${file} has ${text.length} characters, over the ${LIMITS.ruleFileCharacters} a rule that loads on demand may have (${SOURCES.memory})`,
      )
    }
  }
  for (const [file, text] of skills) {
    const lines = lineCount(text)
    if (lines > LIMITS.skillLines) {
      problems.push(`${file} has ${lines} lines, over ${LIMITS.skillLines} (${SOURCES.skills})`)
    }
    const tokens = countTokens(text)
    if (tokens > LIMITS.skillTokens) {
      problems.push(
        `${file} has about ${tokens} tokens, over ${LIMITS.skillTokens} (${SOURCES.skills})`,
      )
    }
  }
  for (const { file, lines } of startup) {
    if (lines > LIMITS.alwaysLoadedLines) {
      problems.push(
        `${file} is always loaded and has ${lines} lines, over ${LIMITS.alwaysLoadedLines} (${SOURCES.memory})`,
      )
    }
  }
  return problems
}
