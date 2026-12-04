import React from 'react'

import { cn } from '@/platform/lib/cn'
import { Button } from '@/platform/ui/Button'
import { Switch } from '@/platform/ui/Switch.client'
import { Text } from '@/platform/ui/Text'

import { KeyHint } from './KeyHint'
import type { LeftPanelProps } from './LeftPanel.client'
import { COARSE_TARGET, HEADING } from './touch'

const toolbarButton = {
  variant: 'secondary',
  size: 'sm',
  className: cn('justify-start', COARSE_TARGET),
} as const

/**
 * The view buttons, each with its key: expand all, collapse, fit view, unpin all, full screen and the help; and the
 * switches to keep dropped parts in place and to turn the single-key shortcuts off.
 */
export function ViewSection(props: LeftPanelProps) {
  const buttons = [
    { label: 'Expand all', keys: 'E', onClick: props.onExpandAll },
    { label: 'Collapse', keys: 'C', onClick: props.onCollapseAll },
    { label: 'Fit view', keys: 'F', onClick: props.onFit },
    { label: 'Unpin all', keys: 'U', onClick: props.onUnpinAll },
    { label: 'Full screen', keys: 'Z', onClick: props.m.toggleFullscreen },
    { label: 'How to use', keys: '?', onClick: () => props.m.setHelpOpen(true) },
  ]
  return (
    <section aria-labelledby="map-actions">
      <Text variant="label" as="h3" className={HEADING} id="map-actions">
        View
      </Text>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {buttons.map(({ label, keys, onClick }) => (
          <Button key={label} {...toolbarButton} onClick={onClick}>
            {label}
            <KeyHint keys={keys} />
          </Button>
        ))}
      </div>
      <Switch
        size="compact"
        className={cn('mt-2 w-full py-1', COARSE_TARGET)}
        checked={props.m.keepDropped}
        onCheckedChange={props.m.setKeepDropped}
        label="Keep parts where I drop them"
      />
      <Switch
        size="compact"
        className={cn('w-full py-1', COARSE_TARGET)}
        checked={props.m.singleKeys}
        onCheckedChange={props.m.setSingleKeys}
        label="Single-key shortcuts"
      />
    </section>
  )
}
