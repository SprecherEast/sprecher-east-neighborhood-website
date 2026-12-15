import { GitBranch, SquareCode } from 'lucide-react'
import React from 'react'

import { Button } from '@/platform/ui/Button'

import type { FileLinks } from './links'
import { COARSE_TARGET } from './touch'

/**
 * The two buttons that open a file: in GitHub always, in VS Code once the reader has saved their checkout folder.
 * One component for every list that names files (the contents of a node, the findings to remove).
 */
export function FileLinkButtons({
  file,
  links,
  name,
}: {
  file: string
  links: FileLinks
  name: string
}) {
  const { github, editor } = links(file)
  const icon = {
    variant: 'ghost',
    size: 'sm',
    className: `size-8 shrink-0 p-0 ${COARSE_TARGET}`,
  } as const
  return (
    <span className="flex shrink-0 items-center">
      <Button
        {...icon}
        href={github}
        external
        aria-label={`Open ${name} in GitHub`}
        title="Open in GitHub"
      >
        <GitBranch aria-hidden="true" className="size-4" />
      </Button>
      {editor ? (
        <Button
          {...icon}
          href={editor}
          aria-label={`Open ${name} in VS Code`}
          title="Open in VS Code"
        >
          <SquareCode aria-hidden="true" className="size-4" />
        </Button>
      ) : null}
    </span>
  )
}
