import React from 'react'

import { Badge } from '@/platform/ui/Badge'
import { Button } from '@/platform/ui/Button'
import { Disclosure } from '@/platform/ui/Disclosure'

import {
  GlanceRows,
  HubList,
  ItemList,
  PartChips,
  Section,
  StatTiles,
  WatchOuts,
} from './DetailsBlocks'
import type { PartDetails } from './details'
import type { HubDetails } from './detailsHubs'
import { FieldCards } from './FieldCards'
import type { HoverPart } from './partHover'
import { COARSE_TARGET } from './touch'

export type BodyActions = {
  onSelect: (part: number) => void
  /** Lights a part on the map while its name is pointed at (`null` clears it) */
  onHoverPart: HoverPart
  onOpen: (id: string) => void
  /** The page of an issue */
  issueUrl: (n: number) => string
  colours: readonly string[]
}

const WHERE: Record<string, string> = {
  request: 'Request body',
  query: 'Query string',
  form: 'Form',
  response: 'Response',
  document: 'Request and response: one document',
}

function Issues({ issues, issueUrl }: { issues: number[]; issueUrl: (n: number) => string }) {
  return (
    <Section title="Issues" count={issues.length}>
      <ul className="flex flex-wrap gap-1.5">
        {issues.map((n) => (
          <li key={n}>
            <Button
              variant="secondary"
              size="sm"
              href={issueUrl(n)}
              external
              className={`rounded-full ${COARSE_TARGET}`}
            >
              #{n}
            </Button>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function WatchOutSection({ items }: { items: string[] }) {
  return (
    <Section id="watch-outs" title="Watch out" count={items.length}>
      <Disclosure variant="link" summary="Gaps and things to keep in mind" defaultOpen>
        <div className="mt-2">
          <WatchOuts items={items} />
        </div>
      </Disclosure>
    </Section>
  )
}

/** The sections of a part's details, in the reference's order; a section with nothing in it is not shown. */
export function PartBody({
  d,
  a,
  layers,
  contents,
}: {
  d: PartDetails
  a: BodyActions
  /** MOCKUP (#1708): the To remove and To build sections of the part, or of the area it is the note of */
  layers?: React.ReactNode
  /** MOCKUP (#1708): what the part holds, listed instead of drawn (a note's sections, a category's libraries) */
  contents?: React.ReactNode
}) {
  return (
    <>
      <Section title="At a glance">
        <GlanceRows rows={d.glance} onSelect={a.onSelect} />
      </Section>
      {layers}
      {contents}
      {d.stats.length > 0 ? (
        <Section title="Size">
          <StatTiles stats={d.stats} />
        </Section>
      ) : null}
      {d.verbs.length > 0 ? (
        <Section title="Methods">
          <ul className="flex flex-wrap gap-1.5">
            {d.verbs.map((verb) => (
              <li key={verb}>
                <Badge variant="official" size="xs" className="font-mono">
                  {verb}
                </Badge>
              </li>
            ))}
          </ul>
          {d.answers ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Answers with{' '}
              <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                {d.answers}
              </code>
            </p>
          ) : null}
        </Section>
      ) : null}
      {d.payload.map((p) => (
        <Section key={p.where} title={WHERE[p.where] ?? p.where} count={p.fields.length}>
          <FieldCards fields={p.fields} onSelect={a.onSelect} />
        </Section>
      ))}
      {d.lists.map((list) => (
        <Section key={list.key} title={list.title} count={list.items.length}>
          <ItemList items={list.items} onSelect={a.onSelect} onHover={a.onHoverPart} />
        </Section>
      ))}
      {d.aliases.length > 0 ? (
        <Section title="Also called">
          <ul className="flex flex-wrap gap-1.5">
            {d.aliases.map((alias) => (
              <li key={alias}>
                <Badge variant="neutral" size="xs">
                  {alias}
                </Badge>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {d.tables.length > 0 ? (
        <Section id="tables" title="Database tables" count={d.tables.length}>
          <PartChips items={d.tables} onSelect={a.onSelect} onHover={a.onHoverPart} />
        </Section>
      ) : null}
      {d.endpoints.length > 0 ? (
        <Section id="endpoints" title="Endpoints" count={d.endpoints.length}>
          <PartChips items={d.endpoints} onSelect={a.onSelect} onHover={a.onHoverPart} mono />
        </Section>
      ) : null}
      {d.fields.length > 0 ? (
        <Section id="fields" title="Fields" count={d.fields.length}>
          <FieldCards fields={d.fields} onSelect={a.onSelect} />
        </Section>
      ) : null}
      {d.referencedBy.length > 0 ? (
        <Section title="Referenced by" count={d.referencedBy.length}>
          <ItemList items={d.referencedBy} onSelect={a.onSelect} onHover={a.onHoverPart} />
        </Section>
      ) : null}
      {d.watchOuts.length > 0 ? <WatchOutSection items={d.watchOuts} /> : null}
      {d.issues.length > 0 ? <Issues issues={d.issues} issueUrl={a.issueUrl} /> : null}
      {d.more.length > 0 ? (
        <Section title="More facts" count={d.more.length}>
          <Disclosure variant="link" summary="Access, hooks and the rest">
            <div className="mt-2">
              <GlanceRows rows={d.more} onSelect={a.onSelect} />
            </div>
          </Disclosure>
        </Section>
      ) : null}
    </>
  )
}

/** The sections of the root's, a domain's or an area's details; a section with nothing in it is not shown. */
export function HubBody({
  d,
  a,
  layers,
  contents,
}: {
  d: HubDetails
  a: BodyActions
  /** MOCKUP (#1708): the To remove and To build sections, after the size */
  layers?: React.ReactNode
  /** MOCKUP (#1708): what an area opens to (its layers, notes, pages, groups), grouped */
  contents?: React.ReactNode
}) {
  return (
    <>
      <Section title="Size">
        <StatTiles stats={d.stats} />
      </Section>
      {layers}
      {contents}
      {d.hubs.items.length > 0 ? (
        <Section title={d.hubs.title} count={d.hubs.items.length}>
          <HubList items={d.hubs.items} colours={a.colours} onOpen={a.onOpen} />
        </Section>
      ) : null}
      {d.links.length > 0 ? (
        <Section title="Links to other groups">
          <HubList items={d.links} colours={a.colours} onOpen={a.onOpen} />
        </Section>
      ) : null}
      {d.common.length > 0 ? (
        <Section title="What they have in common">
          <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
            {d.common.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Section>
      ) : null}
      {d.parts.items.length > 0 ? (
        <Section title={d.parts.title} count={d.parts.items.length}>
          <ItemList items={d.parts.items} onSelect={a.onSelect} onHover={a.onHoverPart} />
        </Section>
      ) : null}
      {d.watchOuts.length > 0 ? <WatchOutSection items={d.watchOuts} /> : null}
      {d.issues.length > 0 ? <Issues issues={d.issues} issueUrl={a.issueUrl} /> : null}
    </>
  )
}
