'use client'

import { Search } from 'lucide-react'
import React, { useEffect, useState } from 'react'

import { cn } from '@/platform/lib/cn'
import { Field } from '@/platform/ui/Field.client'

import { Breadcrumb } from './Breadcrumb'
import { BREADCRUMB_FLOATS } from './panelFrame'
import { kindOf } from './kinds'
import { KeyHint } from './KeyHint'
import { KindSwatch } from './Swatches'
import type { MapState } from './useMapState'
import { COARSE_TARGET } from './touch'

/** The most results listed; the list scrolls past the first few. */
const RESULT_LIMIT = 30

/** The short tag on the right of a result: what kind of part it is, in a word. */
const TAGS: Record<string, string> = {
  collection: 'table',
  global: 'table',
  endpoint: 'endpoint',
  screen: 'screen',
  'shared-component': 'component',
  'business-rule': 'rule',
  'process-doc': 'process',
  'ci-workflow': 'workflow',
  'mcp-tool': 'AI tool',
  'scheduled-task': 'task',
  'platform-area': 'area',
  'page-cluster': 'pages',
  subagent: 'agent',
}
export const resultTag = (type: string) => TAGS[type] ?? type.replace(/-/g, ' ')

/** A number with its word, in the singular for one. */
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * What the controls always show, even reduced: the map's size, the search with its results as the reader types (a list
 * the arrow keys move through, Enter picks the highlighted one), and on a phone where the reader is. Picking a
 * result opens the way down to it, flies to it and fills the details.
 */
export function SearchBlock({ m }: { m: MapState }) {
  const { model, results, query } = m
  const listed = results.slice(0, RESULT_LIMIT)
  // the highlighted result: the first as the reader types, moved by the arrow keys
  const [active, setActive] = useState(0)
  useEffect(() => setActive(0), [query])
  const pick = (part: number) => {
    m.select(part)
    m.setQuery('')
  }
  const optionId = (i: number) => `map-result-${i}`
  const open = query.trim() !== '' && listed.length > 0
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground tabular-nums">
        {[
          count(model.nodes.length, 'part'),
          count(m.clusters.list.length, 'area'),
          count(
            m.layerCounts.size ? [...m.layerCounts.values()].reduce((a, b) => a + b, 0) : 0,
            'link',
          ),
          count(
            model.nodes.filter((n) => n.type === 'collection' || n.type === 'global').length,
            'table',
          ),
          count(model.nodes.filter((n) => n.type === 'endpoint').length, 'endpoint'),
        ].join(' · ')}
      </p>
      <div className="relative">
        <Field label="Find a part" hideLabel>
          <Field.Input
            ref={m.searchInput}
            type="search"
            role="combobox"
            aria-expanded={open}
            aria-controls="map-results"
            aria-autocomplete="list"
            aria-activedescendant={open ? optionId(active) : undefined}
            value={query}
            placeholder="Search the map…"
            leadingIcon={<Search aria-hidden="true" />}
            className="md:pr-10"
            onChange={(e) => m.setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (!open) return
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const next =
                  (active + (e.key === 'ArrowDown' ? 1 : -1) + listed.length) % listed.length
                setActive(next)
                document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' })
              }
              if (e.key === 'Enter') {
                e.preventDefault()
                pick(listed[active].node)
              }
            }}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <KeyHint
          keys="/"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 max-md:hidden"
        />
      </div>
      {open ? (
        <ul
          id="map-results"
          role="listbox"
          aria-label="Search results"
          className="-mx-1 flex max-h-80 flex-col gap-0.5 overflow-y-auto overscroll-contain"
        >
          {listed.map((result, i) => {
            const node = model.nodes[result.node]
            return (
              <li
                key={node.id}
                id={optionId(i)}
                role="option"
                aria-selected={i === active}
                className={cn(
                  'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5',
                  COARSE_TARGET,
                  i === active ? 'bg-primary/20' : 'hover:bg-muted/60',
                )}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(result.node)}
              >
                <KindSwatch token={kindOf(node.type).token} className="size-2.5" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold text-foreground">
                    {node.name}
                  </span>
                  {/* where it is, so two parts with the same name are told apart */}
                  <span className="truncate text-xs text-muted-foreground">
                    {m.clusters.byKey.get(m.clusters.clusterOf[result.node])?.label}
                  </span>
                </span>
                <span className="shrink-0 text-[0.6875rem] font-semibold tracking-wider text-muted-foreground uppercase">
                  {resultTag(node.type)}
                </span>
              </li>
            )
          })}
        </ul>
      ) : query.trim() !== '' ? (
        <p className="text-sm text-muted-foreground" role="status">
          Nothing matches. Try a shorter word.
        </p>
      ) : null}
      {m.rootWidth < BREADCRUMB_FLOATS ? <Breadcrumb m={m} placement="inline" /> : null}
    </div>
  )
}
