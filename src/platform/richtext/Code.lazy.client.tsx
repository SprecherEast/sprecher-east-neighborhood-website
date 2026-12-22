'use client'

import dynamic from 'next/dynamic'
import React, { Component, type ReactNode, Suspense } from 'react'

import { cn } from '@/platform/lib/cn'

import { CopyButton } from './CopyButton.client'
import { type CodeLine, codeLines } from './codeLines'

// The code block's lazy entry (decision 0028): the highlighter, `prism-react-renderer`, is the
// largest part of a post's or event's first load, and most of them have no code block. Split here,
// in a client component, because a Server Component can't split a client component off (Next's
// lazy-loading guide). The server render stays on, so the highlighted code is in the HTML and a
// page that has a code block preloads the highlighter; one that has none never fetches it (#2038).
const HighlightedCode = dynamic(() => import('./Code.client'))

/** The rows of the block: each line's number, then its text */
function CodeRows({ lines }: { lines: CodeLine[] }) {
  return lines.map(({ className, style, content }, i) => (
    <div key={i} className={cn('table-row', className)} style={style}>
      <span className="table-cell text-right text-inverse-foreground/25 select-none">{i + 1}</span>
      <span className="table-cell pl-4">{content}</span>
    </div>
  ))
}

/** The code as plain rows, split as the highlighter splits it, so neither shape moves the page */
function PlainRows({ code }: { code: string }) {
  return <CodeRows lines={codeLines(code).map((content) => ({ content }))} />
}

// If the highlighter's chunk never arrives (a dropped request on a phone, or a chunk a deploy
// removed during a move between pages), the plain rows stay instead of the page's error screen, for
// every visitor and crawler. React's own error boundary pattern (`getDerivedStateFromError`), not
// Next's `catchError`, which adds about 2.6 kB gzip to every post and event page and passes the
// error on for bots; the highlighter throws none of Next's navigation errors for it to let through.
class PlainIfHighlighterFails extends Component<
  { code: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <PlainRows code={this.props.code} /> : this.props.children
  }
}

type Props = {
  code: string
  language?: string
}

/**
 * A code block with line numbers and a copy button, highlighted once the highlighter has loaded.
 * Until then, on a move from another page, the same lines show plain in the same rows, so the
 * block holds its room and nothing below it moves. `next/dynamic`'s own `loading` placeholder is
 * given no props, so it can't draw the lines: this boundary's fallback does, and so does the error
 * boundary if the highlighter never arrives. The frame and the copy button sit outside both, so
 * copying works before the highlighter arrives, and without it.
 */
export function Code({ code, language }: Props) {
  if (!code) return null

  return (
    <pre className="overflow-x-auto rounded border border-border bg-inverse p-4 text-xs text-inverse-foreground">
      <PlainIfHighlighterFails code={code}>
        <Suspense fallback={<PlainRows code={code} />}>
          <HighlightedCode code={code} language={language}>
            {(lines) => <CodeRows lines={lines} />}
          </HighlightedCode>
        </Suspense>
      </PlainIfHighlighterFails>
      <CopyButton code={code} />
    </pre>
  )
}
