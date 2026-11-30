import {
  ExternalLink,
  FileText,
  GitBranch,
  Pin,
  PinOff,
  Route as RouteIcon,
  SquareCode,
  UnfoldVertical,
} from 'lucide-react'
import React from 'react'

import { Button } from '@/platform/ui/Button'
import { Text } from '@/platform/ui/Text'

import type { DetailsContentProps } from './detailsShared'
import { editorUrl, githubUrl, noteNode } from './links'

export function Overview(props: DetailsContentProps) {
  const { model, node: index } = props
  const node = model.nodes[index]
  const note = noteNode(model, index)
  const gaps = model.graph.gaps.filter((gap) => gap.node === node.id)
  const checkout = editorUrl(props.editorFolder, node.path)
  const extraLinks = node.links.filter((path) => path !== node.path)
  return (
    <div className="flex flex-col gap-4">
      {node.summary ? (
        <p className="text-sm leading-relaxed text-foreground">{node.summary}</p>
      ) : (
        <p className="text-sm text-muted-foreground">No summary written yet.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {note >= 0 ? (
          <Button
            variant="primary"
            size="sm"
            href={githubUrl(model.graph.repository, model.nodes[note].path)}
            external
            iconStart={<FileText aria-hidden="true" />}
          >
            Open note
          </Button>
        ) : null}
        <Button
          variant="secondary"
          size="sm"
          href={githubUrl(model.graph.repository, node.path)}
          external
          iconStart={<GitBranch aria-hidden="true" />}
        >
          Open on GitHub
        </Button>
        {checkout ? (
          <Button
            variant="secondary"
            size="sm"
            href={checkout}
            iconStart={<SquareCode aria-hidden="true" />}
          >
            Open in editor
          </Button>
        ) : null}
      </div>
      <p className="text-xs break-all text-muted-foreground">{node.path}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={props.onTrace}
          iconStart={<RouteIcon aria-hidden="true" />}
        >
          Trace a path from here
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={props.onTogglePin}
          iconStart={props.pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
        >
          {props.pinned ? 'Unpin' : 'Pin in place'}
        </Button>
        {model.children[index].length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={props.onToggleFold}
            iconStart={<UnfoldVertical aria-hidden="true" />}
          >
            {props.folded ? `Show ${model.children[index].length} inside` : 'Fold what is inside'}
          </Button>
        ) : null}
      </div>
      {node.facts.length > 0 ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {node.facts.map((fact) => (
            <React.Fragment key={fact.label}>
              <dt className="text-muted-foreground">{fact.label}</dt>
              <dd className="min-w-0 break-words text-foreground">{fact.value}</dd>
            </React.Fragment>
          ))}
        </dl>
      ) : null}
      {node.aliases.length > 0 ? (
        <p className="text-sm text-muted-foreground">Also called: {node.aliases.join(', ')}</p>
      ) : null}
      {node.watchOuts.length > 0 ? (
        <div>
          <Text variant="label" as="h5">
            Watch out
          </Text>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-foreground">
            {node.watchOuts.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {gaps.length > 0 ? (
        <div>
          <Text variant="label" as="h5">
            Gaps in the notes
          </Text>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-warning-strong">
            {gaps.map((gap) => (
              <li key={gap.message}>{gap.message}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {extraLinks.length > 0 ? (
        <div>
          <Text variant="label" as="h5">
            Related files
          </Text>
          <ul className="mt-1 space-y-1 text-sm">
            {extraLinks.map((path) => (
              <li key={path}>
                <Button
                  variant="ghost"
                  size="sm"
                  href={githubUrl(model.graph.repository, path)}
                  external
                  className="h-auto min-h-0 justify-start py-1 text-left font-normal break-all"
                  iconEnd={<ExternalLink aria-hidden="true" />}
                >
                  {path}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
