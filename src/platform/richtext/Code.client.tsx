'use client'
import { Highlight, themes } from 'prism-react-renderer'
import React from 'react'

import type { CodeLine } from './codeLines'

type Props = {
  code: string
  language?: string
  /** Draws the highlighted lines, in the rows the lazy entry draws for the plain code too */
  children: (lines: CodeLine[]) => React.ReactNode
}

/**
 * The code block's highlighting, the inside of its island (decision 0028): only its lazy entry,
 * `Code.lazy.client.tsx`, loads it, so a page downloads the highlighter only when it shows a code
 * block (#2038). A default export, the module shape `next/dynamic` loads, so no other file names it.
 */
export default function HighlightedCode({ code, language = '', children }: Props) {
  return (
    <Highlight code={code} language={language} theme={themes.vsDark}>
      {({ getLineProps, getTokenProps, tokens }) =>
        children(
          tokens.map((line) => {
            const { className, style } = getLineProps({ line })
            return {
              className,
              style,
              content: line.map((token, key) => <span key={key} {...getTokenProps({ token })} />),
            }
          }),
        )
      }
    </Highlight>
  )
}
