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
import { KeyHint } from './KeyHint'
import { Legends } from './Legends.client'
import { ModulesSection } from './ModulesSection'
import { ViewSection } from './ViewSection'
import type { MapModel } from './model'
import type { Vocabulary } from './overview'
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
  /** A dragged part stays where it is dropped, instead of springing back */
  keepDropped: boolean
  onKeepDropped: (keep: boolean) => void
  onFullscreen: () => void
  onHelp: () => void
  onDataView: () => void
  editorFolder: string
  onEditorFolder: (folder: string) => void
  searchRef: React.RefObject<HTMLInputElement | null>
  /** What is on screen, for the legend */
  vocabulary: Vocabulary
  /** The legend sits here where there is no room for it along the bottom */
  legendInPanel: boolean
}

/** The controls below the search: the layout, the two kinds of switch, the view buttons and the legends. */
export function LeftPanel(props: LeftPanelProps) {
  const { model, styles, layout, layersOn } = props
  const [editor, setEditor] = useState(props.editorFolder)
  const layerRows = useMemo(
    () => model.graph.layers.filter((layer) => styles.layers[layer.key]),
    [model, styles],
  )

  return (
    <div className="flex flex-col gap-6 px-4 pt-3 pb-4">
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
        <ul className="mt-2 flex flex-col gap-0.5">
          {layerRows.map((layer) => (
            <li key={layer.key} title={layer.what} className="flex items-center gap-3">
              <Switch
                className="min-h-11 min-w-0 flex-1 lg:min-h-0"
                checked={layersOn.has(layer.key)}
                onCheckedChange={(on) => props.onToggleLayer(layer.key, on)}
                label={
                  <span className="min-w-0">
                    {layer.label}{' '}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {props.layerCounts.get(layer.key) ?? 0}
                    </span>
                  </span>
                }
              />
              <StripeSwatch
                dash={styles.layers[layer.key].dash}
                token={styles.layers[layer.key].token}
                className="w-8"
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

      {props.legendInPanel ? (
        <section aria-label="Legend" className="border-t border-border/50 pt-4">
          <Legends model={model} styles={styles} vocabulary={props.vocabulary} layout="stacked" />
        </section>
      ) : null}
    </div>
  )
}

/**
 * What the controls always show, even reduced: the page's counts and the search with its results, so a part can be
 * found at once on a phone without opening the rest.
 */
export function SearchBlock(props: LeftPanelProps) {
  const { model, results, query } = props
  const nodeWord = model.nodes.length === 1 ? 'part' : 'parts'
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
        Showing {props.shown.nodes} of {model.nodes.length} {nodeWord} · {props.shown.edges} lines
      </p>

      <div>
        <Field
          label="Find a part"
          hideLabel
          layout="bar"
          action={<KeyHint keys="/" className="mx-2" />}
          actionPlacement="inside"
        >
          <Field.Input
            ref={props.searchRef}
            type="search"
            value={query}
            placeholder="Find a part or a route…"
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
    </div>
  )
}
