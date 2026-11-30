import React from 'react'

import { Button } from '@/platform/ui/Button'
import { Switch } from '@/platform/ui/Switch.client'
import { Text } from '@/platform/ui/Text'

import type { LeftPanelProps } from './LeftPanel.client'
import { KindSwatch } from './Swatches'

/** One switch for each area, and "Only" to show a single one alone (Shift-click a switch does the same). */
export function ModulesSection(props: LeftPanelProps) {
  const { clusters, hidden } = props.m
  return (
    <section aria-labelledby="map-modules">
      <div className="flex items-center justify-between gap-2">
        <Text variant="label" as="h3" id="map-modules">
          Areas
        </Text>
        <Button
          variant="ghost"
          size="sm"
          className="max-md:min-h-11"
          onClick={props.onShowAllClusters}
          disabled={hidden.size === 0}
        >
          Show all
        </Button>
      </div>
      <ul className="mt-2 flex flex-col gap-0.5">
        {clusters.list.map((cluster) => (
          <li key={cluster.key} className="flex items-center gap-2">
            <div
              className="min-w-0 flex-1"
              onClickCapture={(e) => {
                if (!e.shiftKey) return
                e.preventDefault()
                e.stopPropagation()
                props.onSoloCluster(cluster.key)
              }}
            >
              <Switch
                className="min-h-11 w-full lg:min-h-9"
                checked={!hidden.has(cluster.key)}
                onCheckedChange={(on) => props.onToggleCluster(cluster.key, on)}
                label={
                  <span className="flex min-w-0 items-center gap-2">
                    <KindSwatch token={cluster.tone} className="size-3" />
                    <span className="truncate">{cluster.label}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {cluster.members.length}
                    </span>
                  </span>
                }
              />
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="max-md:min-h-11"
              aria-label={`Show only ${cluster.label}`}
              onClick={() => props.onSoloCluster(cluster.key)}
            >
              Only
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
