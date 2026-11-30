import React from 'react'

import { Button } from '@/platform/ui/Button'
import { Switch } from '@/platform/ui/Switch.client'
import { Text } from '@/platform/ui/Text'

import type { LeftPanelProps } from './LeftPanel.client'
import { territoriesOf } from './overview'
import { tokenColour } from './Swatches'

/** One switch for each module and area, and "Only" to show a single one alone (Shift-click a switch does the same). */
export function ModulesSection(props: LeftPanelProps) {
  const { model, hiddenModules } = props
  const colours = territoriesOf(model)
  return (
    <section aria-labelledby="map-modules">
      <div className="flex items-center justify-between gap-2">
        <Text variant="label" as="h3" id="map-modules">
          Modules and areas
        </Text>
        <Button
          variant="ghost"
          size="sm"
          onClick={props.onShowAllModules}
          disabled={hiddenModules.size === 0}
        >
          Show all
        </Button>
      </div>
      <ul className="mt-2 flex flex-col gap-1">
        {model.modules.map((module) => (
          <li key={module.key} className="flex items-center gap-2">
            <div
              className="min-w-0 flex-1"
              onClickCapture={(e) => {
                if (!e.shiftKey) return
                e.preventDefault()
                e.stopPropagation()
                props.onSoloModule(module.key)
              }}
            >
              <Switch
                className="min-h-11 w-full lg:min-h-0"
                checked={!hiddenModules.has(module.key)}
                onCheckedChange={(on) => props.onToggleModule(module.key, on)}
                label={
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      style={{ background: tokenColour(colours.get(module.key) ?? 'primary') }}
                      className="size-2.5 shrink-0 rounded-full"
                    />
                    {module.label}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {module.count}
                    </span>
                  </span>
                }
              />
            </div>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Show only ${module.label}`}
              onClick={() => props.onSoloModule(module.key)}
            >
              Only
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
