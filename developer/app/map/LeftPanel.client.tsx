'use client'

import React, { useState } from 'react'

import { cn } from '@/platform/lib/cn'
import { Disclosure } from '@/platform/ui/Disclosure'
import { Field } from '@/platform/ui/Field.client'
import { SegmentedControl } from '@/platform/ui/SegmentedControl'
import { Switch } from '@/platform/ui/Switch.client'
import { Text } from '@/platform/ui/Text'

import { Legends } from './Legends.client'
import { ModulesSection } from './ModulesSection'
import { StripeSwatch } from './Swatches'
import type { Dimension, MapState } from './useMapState'
import { ViewSection } from './ViewSection'
import { COARSE_TARGET } from './touch'

const DIMENSIONS: readonly { key: Dimension; label: string }[] = [
  { key: '2d', label: 'Flat (2D)' },
  { key: '3d', label: 'Depth (3D)' },
]

export type LeftPanelProps = {
  m: MapState
  onToggleLayer: (key: string, on: boolean) => void
  onToggleCluster: (key: string, on: boolean) => void
  onSoloCluster: (key: string) => void
  onShowAllClusters: () => void
  onFit: () => void
  onExpandAll: () => void
  onCollapseAll: () => void
  onUnpinAll: () => void
  onDataView: () => void
  onEditorFolder: (folder: string) => void
  /** The legend sits here where there is no room for it along the bottom */
  legendInPanel: boolean
}

/** The controls below the search: 2D or 3D, the relationship and area switches, the view buttons and the legend. */
export function LeftPanel(props: LeftPanelProps) {
  const { m } = props
  const [editor, setEditor] = useState(m.editorFolder)
  const layers = m.model.graph.layers.filter((layer) => m.styles.layers[layer.key])

  return (
    <div className="flex flex-col gap-6 px-4 pt-3 pb-4">
      <section aria-labelledby="map-dimension">
        <Text variant="label" as="h3" id="map-dimension">
          View
        </Text>
        <SegmentedControl
          size="comfortable"
          className="mt-2 w-full pointer-coarse:h-[calc(2.75rem+2px)] lg:pointer-coarse:h-[calc(2.75rem+2px)]"
          labelledBy="map-dimension"
          options={DIMENSIONS}
          selected={DIMENSIONS.findIndex((d) => d.key === m.dimension)}
          onSelect={(i) => m.setDimension(DIMENSIONS[i].key)}
        />
      </section>

      <section aria-labelledby="map-layers">
        <Text variant="label" as="h3" id="map-layers">
          Relationships
        </Text>
        <ul className="mt-2 flex flex-col gap-0.5">
          {layers.map((layer) => (
            <li key={layer.key} title={layer.what} className="flex items-center gap-3">
              <Switch
                className={cn('min-h-9 min-w-0 flex-1', COARSE_TARGET)}
                checked={m.layersOn.has(layer.key)}
                onCheckedChange={(on) => props.onToggleLayer(layer.key, on)}
                label={
                  <span className="min-w-0">
                    {layer.label}{' '}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {m.layerCounts.get(layer.key) ?? 0}
                    </span>
                  </span>
                }
              />
              <StripeSwatch
                dash={m.styles.layers[layer.key].dash}
                token={m.styles.layers[layer.key].token}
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
          <Legends model={m.model} styles={m.styles} vocabulary={m.vocabulary} layout="stacked" />
        </section>
      ) : null}
    </div>
  )
}
