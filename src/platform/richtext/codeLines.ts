import type React from 'react'

/** One line of a code block as its row draws it */
export type CodeLine = {
  /** The highlighter's own class and colours for the line, once it has drawn it */
  className?: string
  style?: React.CSSProperties
  content: React.ReactNode
}

/**
 * The code's lines as the highlighter splits them: at any line break, an empty line kept as a line
 * break so it holds its height (#2038).
 */
export function codeLines(code: string): string[] {
  return code.split(/\r\n|\r|\n/).map((line) => line || '\n')
}
