import { Expand, Eye, Fullscreen, HelpCircle, Minimize2, Pin, Shrink } from 'lucide-react'
import React from 'react'

import { Button } from '@/platform/ui/Button'
import { Text } from '@/platform/ui/Text'

import type { LeftPanelProps } from './LeftPanel.client'

const toolbarButton = { variant: 'secondary', size: 'sm' } as const

/** The view buttons: fit, expand, collapse, unpin, the data model, full screen and the help. */
export function ViewSection(props: LeftPanelProps) {
  return (
    <section aria-labelledby="map-views">
      <Text variant="label" as="h3" id="map-views">
        View
      </Text>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button {...toolbarButton} iconStart={<Shrink aria-hidden="true" />} onClick={props.onFit}>
          Fit all
        </Button>
        <Button
          {...toolbarButton}
          iconStart={<Expand aria-hidden="true" />}
          onClick={props.onExpandAll}
        >
          Expand all
        </Button>
        <Button
          {...toolbarButton}
          iconStart={<Minimize2 aria-hidden="true" />}
          onClick={props.onCollapseAll}
        >
          Collapse all
        </Button>
        <Button
          {...toolbarButton}
          iconStart={<Pin aria-hidden="true" />}
          onClick={props.onUnpinAll}
          disabled={props.pinnedCount === 0}
        >
          Unpin ({props.pinnedCount})
        </Button>
        <Button
          {...toolbarButton}
          iconStart={<Eye aria-hidden="true" />}
          onClick={props.onDataView}
        >
          Data model
        </Button>
        <Button
          {...toolbarButton}
          iconStart={<Fullscreen aria-hidden="true" />}
          onClick={props.onFullscreen}
        >
          Full screen
        </Button>
        <Button
          {...toolbarButton}
          className="col-span-2"
          iconStart={<HelpCircle aria-hidden="true" />}
          onClick={props.onHelp}
        >
          How to use the map
        </Button>
      </div>
    </section>
  )
}
