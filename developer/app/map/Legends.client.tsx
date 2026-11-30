'use client'

import React, { useMemo } from 'react'

import { Text } from '@/platform/ui/Text'

import type { MapModel } from './model'
import { ShapeSwatch, StripeSwatch } from './Swatches'
import type { Styles } from './style'

/** Plain names for the two groups the scanner puts node types in. */
const GROUP_LABEL: Record<string, string> = {
  product: 'The application',
  'how-we-work': 'How we work',
}

function humanise(key: string) {
  return key.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

/**
 * The two legends, separate on purpose: the colours and shapes of the nodes, and the stripes of the lines. Every
 * entry is read from the graph's own vocabulary, so a new node type or relationship layer appears here by itself.
 */
export function Legends({ model, styles }: { model: MapModel; styles: Styles }) {
  const counts = useMemo(() => {
    const byType = new Map<string, number>()
    for (const node of model.nodes) byType.set(node.type, (byType.get(node.type) ?? 0) + 1)
    return byType
  }, [model])
  const groups = useMemo(() => {
    const out = new Map<string, string[]>()
    for (const type of Object.keys(model.graph.nodeTypes).sort()) {
      const group = model.graph.nodeTypes[type].group
      out.set(group, [...(out.get(group) ?? []), type])
    }
    return [...out]
  }, [model])
  const typesOfLayer = useMemo(() => {
    const out = new Map<string, string[]>()
    for (const [type, info] of Object.entries(model.graph.edgeTypes))
      for (const layer of info.layers) out.set(layer, [...(out.get(layer) ?? []), type])
    return out
  }, [model])

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="legend-nodes">
        <Text variant="label" as="h3" id="legend-nodes">
          Node colours and shapes
        </Text>
        {groups.map(([group, types]) => (
          <div key={group} className="mt-2">
            <p className="text-xs font-semibold text-foreground">
              {GROUP_LABEL[group] ?? humanise(group)}
            </p>
            <ul className="mt-1 grid grid-cols-1 gap-x-3 gap-y-1 min-[420px]:grid-cols-2">
              {types.map((type) => (
                <li
                  key={type}
                  className="flex min-w-0 items-center gap-2 text-xs text-foreground"
                  title={model.graph.nodeTypes[type].what}
                >
                  <ShapeSwatch shape={styles.nodes[type].shape} token={styles.nodes[type].token} />
                  <span className="min-w-0 truncate">{humanise(type)}</span>
                  <span className="ml-auto text-muted-foreground tabular-nums">
                    {counts.get(type) ?? 0}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="mt-2 text-xs text-muted-foreground">
          A ring with a dashed edge is a group that is folded; double-click it to open it. An amber
          dashed ring marks a part with a gap in its notes.
        </p>
      </section>
      <section aria-labelledby="legend-lines">
        <Text variant="label" as="h3" id="legend-lines">
          Line stripes
        </Text>
        <ul className="mt-2 flex flex-col gap-1.5">
          {model.graph.layers.map((layer) => (
            <li key={layer.key} className="flex items-start gap-2 text-xs text-foreground">
              <StripeSwatch
                dash={styles.layers[layer.key].dash}
                token={styles.layers[layer.key].token}
                className="mt-1.5"
              />
              <span className="min-w-0">
                <span className="font-medium">{layer.label}</span>
                <span className="block text-muted-foreground">
                  {(typesOfLayer.get(layer.key) ?? []).join(', ')}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          A line gets thicker when it stands for more links. An arrow shows which way a relationship
          points.
        </p>
      </section>
    </div>
  )
}
