'use client'

import React from 'react'

import { Tabs, type TabsItem } from '@/platform/ui/Tabs.client'
import { Badge } from '@/platform/ui/Badge'

import { ConnectionsTab } from './DetailsConnections'
import { FieldsTab } from './DetailsFields'
import { Overview } from './DetailsOverview'
import { humanise, type DetailsContentProps } from './detailsShared'
import { ShapeSwatch } from './Swatches'

export type { DetailsContentProps } from './detailsShared'

export function DetailsContent(props: DetailsContentProps) {
  const node = props.model.nodes[props.node]
  const style = props.styles.nodes[node.type]
  const items: TabsItem[] = [
    { value: 'overview', trigger: 'Overview', heading: 'Overview', panel: <Overview {...props} /> },
    {
      value: 'connections',
      trigger: 'Connections',
      heading: 'Connections',
      panel: <ConnectionsTab {...props} />,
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
          <ShapeSwatch shape={style.shape} token={style.token} className="size-3" />
          {humanise(node.type)}
        </Badge>
        <Badge variant="outline" size="xs" className="tracking-wider uppercase">
          {props.model.graph.nodeTypes[node.type]?.group === 'how-we-work'
            ? 'How we work'
            : 'The application'}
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
