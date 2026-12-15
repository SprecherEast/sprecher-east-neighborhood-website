'use client'
import { Highlight, themes } from 'prism-react-renderer'
import React from 'react'

import { CodeFrame, CodeRow } from './CodeFrame'

export type CodeProps = {
  code: string
  language?: string
}

/**
 * A code block, highlighted. The highlighter is heavy, so nothing imports this but its lazy entry,
 * `Code.lazy.client.tsx`: a page downloads it only when it shows a code block (decision 0028).
 */
export const Code: React.FC<CodeProps> = ({ code, language = '' }) => {
  if (!code) return null

  return (
    <Highlight code={code} language={language} theme={themes.vsDark}>
      {({ getLineProps, getTokenProps, tokens }) => (
        <CodeFrame code={code}>
          {tokens.map((line, i) => {
            const { className, style } = getLineProps({ line })
            return (
              <CodeRow key={i} number={i + 1} className={className} style={style}>
                {line.map((token, key) => (
                  <span key={key} {...getTokenProps({ token })} />
                ))}
              </CodeRow>
            )
          })}
        </CodeFrame>
      )}
    </Highlight>
  )
}
