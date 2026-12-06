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
import { ARCHITECTURE_LAYERS } from './model'
import { LayerSwatch, StripeSwatch, tokenColour } from './Swatches'
import type { MapLayer } from './types'
import { RevealSection } from './RevealSection'
import type { Dimension, Layout, MapState } from './useMapState'
import { ViewSection } from './ViewSection'
import { COARSE_TARGET, HEADING } from './touch'

const DIMENSIONS: readonly { key: Dimension; label: string }[] = [
  { key: '2d', label: 'Flat (2D)' },
  { key: '3d', label: 'Depth (3D)' },
]
const LAYOUTS: readonly { key: Layout; label: string }[] = [
  { key: 'organic', label: 'Organic' },
  { key: 'mind', label: 'Mind map' },
]
const SEGMENTS =
  'map-segmented mt-2 w-full pointer-coarse:h-[calc(2.75rem+2px)] lg:pointer-coarse:h-[calc(2.75rem+2px)]'

export type LeftPanelProps = {
  m: MapState
  onToggleLayer: (key: string, on: boolean) => void
  onFit: () => void
  onExpandAll: () => void
  onCollapseAll: () => void
  onUnpinAll: () => void
  onEditorFolder: (folder: string) => void
  /** The legend sits here where there is no room for it along the bottom */
  legendInPanel: boolean
}

/**
 * The controls below the search: the layout (organic or mind map, flat or in depth), the relationship switches with
 * their line samples, the endpoint and table switches, the domain chips, the view buttons and the legend.
 */
const ARCHITECTURE_KEYS = new Set(ARCHITECTURE_LAYERS.map((l) => l.key))

/** One relationship switch, beside the sample of its line. */
function LayerRow({ layer, m, onToggleLayer }: LeftPanelProps & { layer: MapLayer }) {
  const style = m.styles.layers[layer.key]
  return (
    <li title={layer.what} className="flex items-center gap-[9px]">
      <Switch
        colour={tokenColour(style.token)}
        className={cn('min-w-0 flex-1 py-1', COARSE_TARGET)}
        checked={m.layersOn.has(layer.key)}
        onCheckedChange={(on) => onToggleLayer(layer.key, on)}
        label={
          <span className="min-w-0">
            {layer.label}{' '}
            <span className="text-xs text-muted-foreground tabular-nums">
              {m.layerCounts.get(layer.key) ?? 0}
            </span>
          </span>
        }
      />
      {ARCHITECTURE_KEYS.has(layer.key) ? (
        <LayerSwatch type={style.type} token={style.token} />
      ) : (
        <StripeSwatch layer={layer.key} type={style.type} token={style.token} />
      )}
    </li>
  )
}

export function LeftPanel(props: LeftPanelProps) {
  const { m } = props
  const [editor, setEditor] = useState(m.editorFolder)
  const layers = m.model.graph.layers.filter((layer) => m.styles.layers[layer.key])

  return (
    <div className="flex flex-col gap-3 px-3.5 py-3">
      <section aria-labelledby="map-layout">
        <Text variant="label" as="h3" className={HEADING} id="map-layout">
          Layout
        </Text>
        <SegmentedControl
          size="comfortable"
          className={SEGMENTS}
          labelledBy="map-layout"
          options={LAYOUTS}
          selected={LAYOUTS.findIndex((l) => l.key === m.layout)}
          onSelect={(i) => m.setLayout(LAYOUTS[i].key)}
        />
        <SegmentedControl
          size="comfortable"
          className={SEGMENTS}
          labelledBy="map-layout"
          options={DIMENSIONS}
          selected={DIMENSIONS.findIndex((d) => d.key === m.dimension)}
          onSelect={(i) => m.setDimension(DIMENSIONS[i].key)}
        />
      </section>

      <section aria-labelledby="map-layers">
        <Text variant="label" as="h3" className={HEADING} id="map-layers">
          Relationships
        </Text>
        <ul className="mt-2 flex flex-col gap-0.5">
          {layers
            .filter((l) => !ARCHITECTURE_KEYS.has(l.key))
            .map((layer) => (
              <LayerRow key={layer.key} layer={layer} {...props} />
            ))}
        </ul>
        {/* MOCKUP (#1708): the two architecture layers, under a heading of their own */}
        <Text
          variant="label"
          as="h4"
          id="map-architecture"
          className={cn(HEADING, 'mt-3 text-muted-foreground')}
        >
          Architecture changes
        </Text>
        <ul className="mt-1 flex flex-col gap-0.5">
          {layers
            .filter((l) => ARCHITECTURE_KEYS.has(l.key))
            .map((layer) => (
              <LayerRow key={layer.key} layer={layer} {...props} />
            ))}
        </ul>
        <RevealSection m={m} />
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
