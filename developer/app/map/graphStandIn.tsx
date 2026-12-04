import React from 'react'

import { Button } from '@/platform/ui/Button'

import type { GraphProps } from './graphTypes'

/** For the page's tests, in place of `next/dynamic`: every graph is a list of the nodes it would draw, marked lit or hovered as the look says. */
export default function dynamic() {
  return function GraphStandIn({ data, look, onNodeClick, onBackgroundClick }: GraphProps) {
    return (
      <ul aria-label="Drawn nodes">
        <li>
          <Button variant="ghost" size="sm" tabIndex={-1} onClick={onBackgroundClick}>
            Empty space
          </Button>
        </li>
        {data.nodes.map((node) => (
          <li
            key={node.id}
            data-lit={look.focus?.nodes.has(node.id) ?? false}
            data-hovered={look.hovered === node.id}
          >
            <Button variant="ghost" size="sm" tabIndex={-1} onClick={() => onNodeClick(node)}>
              {node.label}
            </Button>
          </li>
        ))}
      </ul>
    )
  }
}
