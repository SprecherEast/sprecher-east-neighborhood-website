'use client'

import dynamic from 'next/dynamic'
import React, { Suspense } from 'react'

import type { CodeProps } from './Code.client'
import { CodeFrame, CodeRow, codeLines } from './CodeFrame'

// The code block's lazy entry (decision 0028): the highlighter, `prism-react-renderer`, is the
// largest part of a post's or event's first load, and most of them have no code block. Split here,
// in a client component, because a Server Component can't split a client component off (Next's
// lazy-loading guide). The server still draws the highlighted code, so it is in the HTML and a page
// that has a code block fetches the highlighter at once; one that has none never does (#2038).
const HighlightedCode = dynamic(() => import('./Code.client').then((m) => m.Code))

/** The code's own lines, unhighlighted, in the same frame and rows, so the block holds its room */
function PlainCode({ code }: { code: string }) {
  return (
    <CodeFrame code={code}>
      {codeLines(code).map((line, i) => (
        <CodeRow key={i} number={i + 1}>
          {line}
        </CodeRow>
      ))}
    </CodeFrame>
  )
}

/**
 * A code block, highlighted once its code has loaded. Until then, on a move from another page, it
 * shows the same code plain. `next/dynamic`'s own `loading` placeholder is given no props, so the
 * placeholder that has the block's lines and height is this boundary's.
 */
export function Code({ code, language }: CodeProps) {
  if (!code) return null

  return (
    <Suspense fallback={<PlainCode code={code} />}>
      <HighlightedCode code={code} language={language} />
    </Suspense>
  )
}
