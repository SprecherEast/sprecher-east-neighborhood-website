'use client'

import { Search } from 'lucide-react'
import React, { useMemo, useState } from 'react'

import { Button } from '@/platform/ui/Button'
import { Disclosure } from '@/platform/ui/Disclosure'
import { Field } from '@/platform/ui/Field.client'
import { SegmentedControl } from '@/platform/ui/SegmentedControl'
import { Switch } from '@/platform/ui/Switch.client'
import { Text } from '@/platform/ui/Text'

import type { LayoutMode } from './engine'
import { Legends } from './Legends.client'
import { ModulesSection } from './ModulesSection'
import { ViewSection } from './ViewSection'
import type { MapModel } from './model'
import type { SearchResult } from './search'
import type { Styles } from './style'
import { StripeSwatch } from './Swatches'

const LAYOUTS: readonly { key: LayoutMode; label: string }[] = [
  { key: 'free', label: 'Free layout' },
  { key: 'mind', label: 'Mind map' },
]

export type LeftPanelProps = {
  model: MapModel
  styles: Styles
  layout: LayoutMode
  onLayout: (layout: LayoutMode) => void
  layersOn: ReadonlySet<string>
  onToggleLayer: (key: string, on: boolean) => void
  /** Relationships in each layer, for its switch */
  layerCounts: ReadonlyMap<string, number>
  hiddenModules: ReadonlySet<string>
  onToggleModule: (key: string, on: boolean) => void
  onSoloModule: (key: string) => void
  onShowAllModules: () => void
  query: string
  onQuery: (query: string) => void
  results: readonly SearchResult[]
  onPick: (node: number) => void
  shown: { nodes: number; edges: number }
  pinnedCount: number
  onFit: () => void
  onExpandAll: () => void
  onCollapseAll: () => void
  onUnpinAll: () => void
  onFullscreen: () => void
  onHelp: () => void
  onDataView: () => void
  editorFolder: string
  onEditorFolder: (folder: string) => void
  searchRef: React.RefObject<HTMLInputElement | null>
}

/** The controls: search, the layout, the two kinds of switch, the view buttons and the legends. */
export function LeftPanel(props: LeftPanelProps) {
  const { model, styles, layout, layersOn, results, query } = props
  const [editor, setEditor] = useState(props.editorFolder)
  const nodeWord = model.nodes.length === 1 ? 'part' : 'parts'
  const layerRows = useMemo(
    () => model.graph.layers.filter((layer) => styles.layers[layer.key]),
    [model, styles],
  )

  return (
    <div className="flex flex-col gap-5 px-3 py-3">
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Showing {props.shown.nodes} of {model.nodes.length} {nodeWord} and {props.shown.edges} of{' '}
        {model.edges.length} relationships.
      </p>

      <div>
        <Field
          label="Find a part"
          hint="By name, alias, path, route, field or endpoint. Press / to jump here."
        >
          <Field.Input
            ref={props.searchRef}
            type="search"
            value={query}
            placeholder="events, /api/posts, venue…"
            leadingIcon={<Search aria-hidden="true" />}
            onChange={(e) => props.onQuery(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        {query.trim() !== '' ? (
          results.length > 0 ? (
            <ul aria-label="Search results" className="mt-2 flex max-h-56 flex-col overflow-y-auto">
              {results.slice(0, 12).map((result) => {
                const node = model.nodes[result.node]
                return (
                  <li key={node.id}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start text-left font-normal"
                      onClick={() => props.onPick(result.node)}
                    >
                      <span className="min-w-0 flex-1 truncate">{node.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {node.type} · {result.matched}
                      </span>
                    </Button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground" role="status">
              Nothing matches. Try a shorter word.
            </p>
          )
        ) : null}
      </div>

      <section aria-labelledby="map-layout">
        <Text variant="label" as="h3" id="map-layout">
          Layout
        </Text>
        <SegmentedControl
          size="comfortable"
          className="mt-2 w-full"
          labelledBy="map-layout"
          options={LAYOUTS}
          selected={LAYOUTS.findIndex((l) => l.key === layout)}
          onSelect={(i) => props.onLayout(LAYOUTS[i].key)}
        />
      </section>

      <section aria-labelledby="map-layers">
        <Text variant="label" as="h3" id="map-layers">
          Relationships
        </Text>
        <ul className="mt-2 flex flex-col gap-1">
          {layerRows.map((layer) => (
            <li key={layer.key} title={layer.what}>
              <Switch
                className="min-h-11 w-full lg:min-h-0"
                checked={layersOn.has(layer.key)}
                onCheckedChange={(on) => props.onToggleLayer(layer.key, on)}
                label={
                  <span className="flex min-w-0 items-center gap-2">
                    <StripeSwatch
                      dash={styles.layers[layer.key].dash}
                      token={styles.layers[layer.key].token}
                    />
                    <span className="min-w-0">
                      {layer.label}{' '}
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {props.layerCounts.get(layer.key) ?? 0}
                      </span>
                    </span>
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      </section>

      <ModulesSection {...props} />

      <ViewSection {...props} />

      <Disclosure variant="link" summary="Editor links">
        <Field
          label="Your checkout folder"
          hint="Saved on this device only. “Open in editor” appears once it is set."
          className="mt-2"
        >
          <Field.Input
            value={editor}
            placeholder="/Users/you/code/sprecher-east"
            onChange={(e) => setEditor(e.target.value)}
            onBlur={() => props.onEditorFolder(editor)}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
      </Disclosure>

      <section aria-labelledby="map-legend" className="border-t border-border pt-4">
        <Text variant="subsection" as="h3" id="map-legend" className="mb-3 text-base">
          Legend
        </Text>
        <Legends model={model} styles={styles} />
      </section>
    </div>
  )
}
