'use client'

import React from 'react'

import { Tabs, type TabsItem } from '@/platform/ui/Tabs.client'
import { Text } from '@/platform/ui/Text'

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
    <div className="px-3 py-3">
      <div className="mb-3 flex items-center gap-2">
        <ShapeSwatch shape={style.shape} token={style.token} />
        <Text variant="small" as="span" className="text-foreground">
          {humanise(node.type)} ·{' '}
          {props.model.graph.nodeTypes[node.type]?.group === 'how-we-work'
            ? 'how we work'
            : 'the application'}
        </Text>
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
