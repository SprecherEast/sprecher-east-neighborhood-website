import { GitBranch, SquareCode } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'

import type { ContentGroup, ContentItem } from './contents'
import { ROW, Section } from './DetailsBlocks'
import { kindByKey } from './kinds'
import { partHover, type HoverPart } from './partHover'
import { GlowDot, tokenColour } from './Swatches'
import { COARSE_TARGET } from './touch'

/** The links of one file: on GitHub always, in VS Code once the checkout folder is saved. */
export type FileLinks = (file: string) => { github: string; editor: string | null }

/** A row takes the room its links leave, so they always stay in view. */
const FILL = 'w-auto min-w-0 flex-1'

const fileName = (file: string) => file.split('#')[0].split('/').at(-1) ?? file

function Links({ file, links, name }: { file: string; links: FileLinks; name: string }) {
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

function Row({
  item,
  links,
  shared,
  onSelect,
  onOpen,
  onHover,
}: {
  item: ContentItem
  links: FileLinks
  shared: boolean
  onSelect: (part: number) => void
  onOpen: (node: string) => void
  onHover?: HoverPart
}) {
  const body = (
    <>
      <GlowDot colour={tokenColour(kindByKey(item.kind).token)} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium break-words whitespace-normal text-foreground">
          {item.name}
        </span>
        {/* a section of the document shows no file: it opens at its heading in the document */}
        {shared || item.file.includes('#') ? null : (
          <span className="truncate font-mono text-[11px] text-muted-foreground">
            {fileName(item.file)}
          </span>
        )}
      </span>
      {item.side ? (
        <span className="max-w-[35%] shrink-0 truncate text-[11px] text-muted-foreground">
          {item.side}
        </span>
      ) : null}
    </>
  )
  return (
    <li
      className="flex items-center gap-1"
      {...(item.part >= 0 ? partHover(onHover, item.part) : {})}
    >
      {item.part >= 0 || item.node ? (
        <Button
          variant="ghost"
          size="sm"
          className={cn(ROW, FILL)}
          onClick={() => (item.node ? onOpen(item.node) : onSelect(item.part))}
        >
          {body}
        </Button>
      ) : (
        <span className={cn(ROW, FILL, 'flex items-center')}>{body}</span>
      )}
      {shared ? null : <Links file={item.file} links={links} name={item.name} />}
    </li>
  )
}

/**
 * What a node holds, one section per group (a note's headings and its rules by layer, a category's
 * libraries, a folded group's parts), each row picking its part, with links to open its file in GitHub and VS Code;
 * a group whose rows share one file links it once, on its heading.
 */
export function ContentSections({
  groups,
  links,
  onSelect,
  onOpen,
  onHover,
}: {
  groups: ContentGroup[]
  links: FileLinks
  onSelect: (part: number) => void
  /** Picks a node that is no part of the graph (the foundation), by its id on the map */
  onOpen: (node: string) => void
  onHover?: HoverPart
}) {
  return (
    <>
      {groups.map((g) => (
        <Section key={g.key} id={`contents-${g.key}`} title={g.title} count={g.items.length}>
          {g.file ? (
            <div className="-mt-1 mb-1 flex items-center gap-1 text-[11px] text-muted-foreground">
              <span className="min-w-0 truncate font-mono">{fileName(g.file)}</span>
              <Links file={g.file} links={links} name={fileName(g.file)} />
            </div>
          ) : null}
          <ul className="-mx-2 flex flex-col">
            {g.items.map((item) => (
              <Row
                key={`${item.part}|${item.name}`}
                item={item}
                links={links}
                shared={g.file !== undefined}
                onSelect={onSelect}
                onOpen={onOpen}
                onHover={onHover}
              />
            ))}
          </ul>
        </Section>
      ))}
    </>
  )
}
