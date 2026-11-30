'use client'

import { Search } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'
import { Field } from '@/platform/ui/Field.client'

import { Breadcrumb } from './Breadcrumb'
import { humanise } from './detailsShared'
import { BREADCRUMB_FLOATS } from './panelFrame'
import { kindOf } from './kinds'
import { KeyHint } from './KeyHint'
import { KindSwatch } from './Swatches'
import type { MapState } from './useMapState'
import { COARSE_TARGET } from './touch'

/** Results shown as the reader types: enough to choose from without scrolling a phone's sheet. */
const RESULT_LIMIT = 8

/** A number with its word, in the singular for one. */
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * What the controls always show, even reduced: the counts, the search with its results as the reader types (Enter
 * picks the first), and on a phone where the reader is. Picking a result opens its area and flies to it.
 */
export function SearchBlock({ m }: { m: MapState }) {
  const { model, results, query } = m
  const parts = m.shown.nodes.filter((n) => n.part >= 0).length
  const areas = m.shown.nodes.length - parts
  const pick = (part: number) => {
    m.select(part)
    m.setQuery('')
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
        {count(areas, 'area')}
        {parts > 0 ? ` and ${count(parts, 'part')}` : ''} shown of {model.nodes.length} parts ·{' '}
        {count(m.shown.links.length, 'line')}
      </p>
      <div className="relative">
        <Field label="Find a part" hideLabel>
          <Field.Input
            ref={m.searchInput}
            type="search"
            value={query}
            placeholder="Find a part or a route…"
            leadingIcon={<Search aria-hidden="true" />}
            className="md:pr-10"
            onChange={(e) => m.setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results.length > 0) {
                e.preventDefault()
                pick(results[0].node)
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
      {query.trim() !== '' ? (
        results.length > 0 ? (
          <ul aria-label="Search results" className="-mx-1 flex max-h-72 flex-col overflow-y-auto">
            {results.slice(0, RESULT_LIMIT).map((result) => {
              const node = model.nodes[result.node]
              return (
                <li key={node.id}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={cn(
                      'min-h-9 w-full justify-start gap-2.5 text-left font-normal',
                      COARSE_TARGET,
                    )}
                    onClick={() => pick(result.node)}
                  >
                    <KindSwatch token={kindOf(node.type).token} />
                    <span className="min-w-0 flex-1 truncate">{node.name}</span>
                    {/* what it is and where, so two parts with the same name are told apart */}
                    <span className="max-w-[45%] shrink-0 truncate text-xs text-muted-foreground">
                      {humanise(node.type)} ·{' '}
                      {m.clusters.byKey.get(m.clusters.clusterOf[result.node])?.label}
                    </span>
                  </Button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">
            Nothing matches. Try a shorter word.
          </p>
        )
      ) : null}
      {m.rootWidth < BREADCRUMB_FLOATS ? <Breadcrumb m={m} placement="inline" /> : null}
    </div>
  )
}
