/** The fewest characters before a colon that say what a component is; "A form:" alone does not. */
const ENOUGH = 30

/** Drops the asides in parentheses, the ones inside others first. */
function withoutAsides(text: string): string {
  const shorter = text.replace(/\s*\([^()]*\)/g, '')
  return shorter === text ? text : withoutAsides(shorter)
}

/**
 * A component's description in one line for its panel: what it is, from the first sentence of the comment in its code,
 * without issue numbers, code marks and the details that follow a colon. The whole comment is in the reference.
 */
export function oneLine(description: string): string {
  // A new sentence may start with a code mark or a quote, so it is found before the marks are dropped
  const [first] = withoutAsides(description).split(/(?<=[.!?])\s+(?=[A-Z`"'])/)
  const sentence = first.replaceAll('`', '')
  const details = sentence.search(/[:;]\s/)
  const line = (details >= ENOUGH ? sentence.slice(0, details) : sentence).trim()
  return line === '' || /[.!?]$/.test(line) ? line : `${line}.`
}
