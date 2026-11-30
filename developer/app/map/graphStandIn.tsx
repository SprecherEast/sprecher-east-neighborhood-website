import React from 'react'

import { Button } from '@/platform/ui/Button'

import type { GraphProps } from './graphTypes'

/** For the page's tests, in place of `next/dynamic`: every graph is a list of the nodes it would draw. */
export default function dynamic() {
  return function GraphStandIn({ data, onNodeClick }: GraphProps) {
    return (
      <ul aria-label="Drawn nodes">
        {data.nodes.map((node) => (
          <li key={node.id}>
            <Button variant="ghost" size="sm" tabIndex={-1} onClick={() => onNodeClick(node)}>
              {node.label}
            </Button>
          </li>
        ))}
      </ul>
    )
  }
}
