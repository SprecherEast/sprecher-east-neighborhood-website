import { Expand, Fullscreen, HelpCircle, Minimize2, Pin, Shrink } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'
import { Switch } from '@/platform/ui/Switch.client'
import { Text } from '@/platform/ui/Text'

import { KeyHint } from './KeyHint'
import type { LeftPanelProps } from './LeftPanel.client'
import { COARSE_TARGET } from './touch'

const toolbarButton = {
  variant: 'secondary',
  size: 'sm',
  className: cn('justify-start', COARSE_TARGET),
} as const

/** The view buttons, each with its key: expand all, collapse, fit view, unpin all, full screen and the help. */
export function ViewSection(props: LeftPanelProps) {
  const buttons = [
    { label: 'Expand all', keys: 'E', icon: Expand, onClick: props.onExpandAll },
    { label: 'Collapse', keys: 'C', icon: Minimize2, onClick: props.onCollapseAll },
    { label: 'Fit view', keys: 'F', icon: Shrink, onClick: props.onFit },
    { label: 'Unpin all', keys: 'U', icon: Pin, onClick: props.onUnpinAll },
    { label: 'Full screen', keys: 'Z', icon: Fullscreen, onClick: props.m.toggleFullscreen },
    { label: 'How to use', keys: '?', icon: HelpCircle, onClick: () => props.m.setHelpOpen(true) },
  ]
  return (
    <section aria-labelledby="map-actions">
      <Text variant="label" as="h3" id="map-actions">
        View
      </Text>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {buttons.map(({ label, keys, icon: Icon, onClick }) => (
          <Button
            key={label}
            {...toolbarButton}
            iconStart={<Icon aria-hidden="true" />}
            onClick={onClick}
          >
            {label}
            <KeyHint keys={keys} />
          </Button>
        ))}
      </div>
      <Switch
        className={cn('mt-2 min-h-9 w-full', COARSE_TARGET)}
        checked={props.m.keepDropped}
        onCheckedChange={props.m.setKeepDropped}
        label="Keep parts where I drop them"
      />
    </section>
  )
}
