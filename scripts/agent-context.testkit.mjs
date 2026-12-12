/**
 * Shared by the load-trigger tests of the split guidelines (#1590): which tracked files a part
 * names, so a test can check that each of them loads the part that governs it.
 */

import { LIMITS } from './agent-context-limits.mjs'

/**
 * The tracked files that `text` names in backticks, by their exact path. A folder is skipped (it
 * would name every file under it, and a part says "the accounts module" in prose, not as a rule
 * for each file in it), and so are documents (`.md`), URLs, absolute server paths, globs and
 * placeholders: they are read, not edited as code.
 */
export function namedFiles(text, tracked) {
  const files = new Set()
  for (const [, token] of text.matchAll(/`([^`\s]+)`/g)) {
    const path = token
      .replace(/#.*$/, '')
      .replace(/\(\)$/, '')
      .replace(/[,.:;]+$/, '')
      .replace(/^\.\//, '')
    if (!path || /^(https?:|[/~])|[*<>{}$=]/.test(path)) continue
    if (tracked.includes(path) && !path.endsWith('.md')) files.add(path)
  }
  return [...files].sort()
}

/**
 * The published size limit for a rule that loads on demand, in characters, for a test of a split
 * guideline (#1622). It replaces the line count the split tests once used: the limit is the
 * source's, in `agent-context-limits.mjs`, and the guideline on writing rules states it.
 */
export const withinRuleLimit = (text) => text.length < LIMITS.ruleFileCharacters
