import React from 'react'

import { cn } from '@/platform/lib/cn'

import { CopyButton } from './CopyButton.client'

/**
 * The code block's frame and rows, drawn the same by the highlighted code (`Code.client.tsx`) and by
 * its placeholder while the highlighter loads (`Code.lazy.client.tsx`, #2038), so the block takes
 * the same room before and after and nothing below it moves.
 */
export function CodeFrame({ code, children }: { code: string; children: React.ReactNode }) {
  return (
    <pre className="overflow-x-auto rounded border border-border bg-inverse p-4 text-xs text-inverse-foreground">
      {children}
      <CopyButton code={code} />
    </pre>
  )
}

type CodeRowProps = {
  /** The line's number, counted from 1 */
  number: number
  /** The highlighter's own class and colours for the line, when it has drawn it */
  className?: string
  style?: React.CSSProperties
  children: React.ReactNode
}

/** One line of code: its number, then its text */
export function CodeRow({ number, className, style, children }: CodeRowProps) {
  return (
    <div className={cn('table-row', className)} style={style}>
      <span className="table-cell text-right text-inverse-foreground/25 select-none">{number}</span>
      <span className="table-cell pl-4">{children}</span>
    </div>
  )
}

/**
 * The code's lines as the highlighter splits them: at any line break, an empty line kept as a line
 * break so it holds its height.
 */
export function codeLines(code: string): string[] {
  return code.split(/\r\n|\r|\n/).map((line) => line || '\n')
}
