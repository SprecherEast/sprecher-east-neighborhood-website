import { Expand, Eye, Fullscreen, HelpCircle, Minimize2, Pin, Shrink } from 'lucide-react'
import React from 'react'

import { Button } from '@/platform/ui/Button'
import { Switch } from '@/platform/ui/Switch.client'
import { Text } from '@/platform/ui/Text'

import { KeyHint } from './KeyHint'
import type { LeftPanelProps } from './LeftPanel.client'

const toolbarButton = {
  variant: 'secondary',
  size: 'sm',
  className: 'justify-start max-md:min-h-11',
} as const

/** The view buttons: fit, open and close every area, unpin, the data model, full screen and the help. */
export function ViewSection(props: LeftPanelProps) {
  return (
    <section aria-labelledby="map-actions">
      <Text variant="label" as="h3" id="map-actions">
        Actions
      </Text>
      <Switch
        className="mt-2 min-h-11 w-full lg:min-h-0"
        checked={props.m.keepDropped}
        onCheckedChange={props.m.setKeepDropped}
        label="Keep parts where I drop them"
      />
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button {...toolbarButton} iconStart={<Shrink aria-hidden="true" />} onClick={props.onFit}>
          Fit all
          <KeyHint keys="F" />
        </Button>
        <Button
          {...toolbarButton}
          iconStart={<Expand aria-hidden="true" />}
          onClick={props.onExpandAll}
        >
          Open all
          <KeyHint keys="E" />
        </Button>
        <Button
          {...toolbarButton}
          iconStart={<Minimize2 aria-hidden="true" />}
          onClick={props.onCollapseAll}
        >
          Close all
          <KeyHint keys="C" />
        </Button>
        <Button
          {...toolbarButton}
          iconStart={<Pin aria-hidden="true" />}
          onClick={props.onUnpinAll}
          disabled={props.m.pinnedCount === 0}
        >
          Unpin ({props.m.pinnedCount})
          <KeyHint keys="U" />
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
          onClick={props.m.toggleFullscreen}
        >
          Full screen
          <KeyHint keys="⇧F" />
        </Button>
        <Button
          {...toolbarButton}
          className="col-span-2 justify-start max-md:min-h-11"
          iconStart={<HelpCircle aria-hidden="true" />}
          onClick={() => props.m.setHelpOpen(true)}
        >
          How to use the map
        </Button>
      </div>
    </section>
  )
}
