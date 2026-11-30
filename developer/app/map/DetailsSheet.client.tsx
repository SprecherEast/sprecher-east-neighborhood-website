'use client'

import React from 'react'

import { Badge } from '@/platform/ui/Badge'
import { Tabs, type TabsItem } from '@/platform/ui/Tabs.client'

import { NeighbourList } from './DetailsConnections'
import { FieldsTab } from './DetailsFields'
import { Overview } from './DetailsOverview'
import type { DetailsContentProps } from './detailsShared'
import { humanise } from './detailsShared'
import { FloatingPanel } from './FloatingPanel.client'
import { kindOf } from './kinds'
import { connections } from './links'
import { DETAILS_WIDTH, PANEL_GAP } from './panelFrame'
import { KindSwatch } from './Swatches'
import type { MapState } from './useMapState'

/** The selected part's details, in tabs: what it is, what it uses, what uses it, and its fields. */
export function DetailsContent(props: DetailsContentProps) {
  const node = props.model.nodes[props.node]
  const kind = kindOf(node.type)
  const c = connections(props.model, props.node)
  const items: TabsItem[] = [
    { value: 'overview', trigger: 'Overview', heading: 'Overview', panel: <Overview {...props} /> },
    {
      value: 'uses',
      trigger: `Uses (${c.uses.length})`,
      heading: 'Uses',
      panel: <NeighbourList {...props} direction="uses" />,
    },
    {
      value: 'used-by',
      trigger: `Used by (${c.usedBy.length})`,
      heading: 'Used by',
      panel: <NeighbourList {...props} direction="usedBy" />,
    },
  ]
  if (node.fields.length > 0)
    items.push({
      value: 'fields',
      trigger: `Fields (${node.fields.length})`,
      heading: 'Fields',
      panel: <FieldsTab {...props} />,
    })
  return (
    <div className="px-4 pt-3 pb-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge variant="official" size="xs" className="tracking-wider uppercase">
          <KindSwatch token={kind.token} className="size-3" />
          {humanise(node.type)}
        </Badge>
        <Badge variant="outline" size="xs" className="tracking-wider uppercase">
          {props.areaLabel}
        </Badge>
      </div>
      <Tabs
        key={node.id}
        label={`About ${node.name}`}
        items={items}
        defaultValue="overview"
        headingAs="h4"
      />
    </div>
  )
}

/** The details panel: floating, draggable and resizable on a wide screen, a bottom sheet on a phone. */
export function DetailsSheet({ m }: { m: MapState }) {
  const { model, selected, clusters } = m
  const key = clusters.clusterOf[selected]
  const area = clusters.byKey.get(key)?.label ?? ''
  return (
    <FloatingPanel
      key="details"
      title={model.nodes[selected].name}
      label="Details"
      initial={{
        x: Math.max(PANEL_GAP, m.rootWidth - DETAILS_WIDTH - PANEL_GAP),
        y: PANEL_GAP,
        width: DETAILS_WIDTH,
      }}
      resizeFrom="left"
      sheet="bottom"
      container={m.root}
      startReduced={m.desktop && !m.wide}
      onClose={() => m.setDetailsOpen(false)}
      reserveBottom="2.75rem"
      className={m.desktop ? undefined : 'bottom-10 max-h-[46%]'}
    >
      <DetailsContent
        model={model}
        styles={m.styles}
        node={selected}
        areaLabel={area}
        editorFolder={m.editorFolder}
        onSelect={m.select}
        onCloseArea={() => {
          m.select(-1)
          m.toggleCluster(key)
        }}
        onTrace={m.startTrace}
      />
    </FloatingPanel>
  )
}
