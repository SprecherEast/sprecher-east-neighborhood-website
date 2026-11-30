'use client'

import { PanelLeft } from 'lucide-react'
import React, { useMemo } from 'react'

import { cn } from '@/platform/lib/cn'

import { Button } from '@/platform/ui/Button'
import { Dialog } from '@/platform/ui/Dialog.client'

import { Breadcrumb } from './Breadcrumb'
import { ControlsPanel } from './ControlsPanel.client'
import { DetailsContent } from './DetailsPanel.client'
import { FloatingPanel } from './FloatingPanel.client'
import { GLASS_SURFACE as GLASS } from '@/platform/ui/glassSurface'
import { LegendDock } from './LegendDock.client'
import { HelpBody } from './HelpBody'
import { MapFooter } from './MapFooter'
import {
  CONTROLS_REACH,
  DETAILS_REACH,
  DOCK_MIN_WIDTH,
  reservedSides,
  DETAILS_WIDTH,
  OVERVIEW_REACH,
  PANEL_GAP,
} from './panelFrame'
import { connections } from './links'
import { MapView } from './MapView.client'
import type { MapGraph } from './types'
import { useMapState } from './useMapState'
import { useMapKeyboard } from './useMapKeyboard'

export type SystemMapProps = {
  graph: MapGraph
  /** When the page was built (ISO date), and the command that builds it again */
  builtAt: string
  rebuildCommand: string
}

/** The system map page: the canvas with its three panels, the overview map, the breadcrumbs and the keyboard. */
export function SystemMap({ graph, builtAt, rebuildCommand }: SystemMapProps) {
  const m = useMapState(graph)
  useMapKeyboard(m)
  const {
    model,
    styles,
    gapNodes,
    layout,
    hiddenModules,
    collapsed,
    selected,
    route,
    pinned,
    setPinned,
    leftOpen,
    setLeftOpen,
    detailsOpen,
    setDetailsOpen,
    helpOpen,
    setHelpOpen,
    ready,
    setReady,
    status,
    editorFolder,
    rootWidth,
    root,
    view,
    desktop,
    wide,
    reducedMotion,
    matches,
    select,
    toggleFold,
    startTrace,
    radii,
    descendants,
    edges,
    vocabulary,
    keepDropped,
  } = m
  const inputs = useMemo(
    () => ({
      model,
      styles,
      layout,
      hiddenModules,
      collapsed,
      selected,
      route,
      matches,
      gapNodes,
      radii,
      descendants,
      edges,
      keepDropped,
      motion: !reducedMotion,
    }),
    [
      keepDropped,
      model,
      styles,
      layout,
      radii,
      descendants,
      edges,
      hiddenModules,
      collapsed,
      selected,
      route,
      matches,
      gapNodes,
      reducedMotion,
    ],
  )

  // The panels' default places, so the map is framed in the free space; a panel the reader moves is theirs to place
  const sides = reservedSides(
    rootWidth,
    desktop && leftOpen ? CONTROLS_REACH : 0,
    desktop && detailsOpen && selected >= 0 ? DETAILS_REACH : 0,
  )
  // the legend docks along the bottom where it has the room, else it sits in the controls
  const dockLeft = leftOpen ? CONTROLS_REACH : PANEL_GAP
  const dockRight = detailsOpen && selected >= 0 ? DETAILS_REACH : OVERVIEW_REACH
  const docked = wide && rootWidth - dockLeft - dockRight >= DOCK_MIN_WIDTH
  const insets = useMemo(
    () => ({
      left: sides.left,
      right: sides.right,
      // on a phone the controls card stays at the top, with the search in it
      top: !desktop && leftOpen ? (detailsOpen && selected >= 0 ? 72 : 176) : 0,
      // room for the legend along the bottom of a wide screen, and for the details sheet on a phone
      bottom: wide
        ? 150
        : desktop
          ? 34
          : detailsOpen && selected >= 0
            ? (root.current?.clientHeight ?? 800) * 0.55
            : 56,
    }),
    [desktop, wide, leftOpen, detailsOpen, selected, root, sides.left, sides.right],
  )

  const events = useMemo(
    () => ({ onSelect: select, onToggleCollapse: toggleFold, onPinnedChange: setPinned }),
    [select, toggleFold, setPinned],
  )

  const ancestors = useMemo(() => {
    if (selected < 0) return []
    const chain: number[] = []
    for (let at = selected; at >= 0; at = model.parent[at]) chain.unshift(at)
    return chain
  }, [model, selected])

  const node = selected >= 0 ? model.nodes[selected] : null
  const announcement = node
    ? `${node.name}, ${node.type.replace(/-/g, ' ')}. ${connections(model, selected).uses.length} uses, ${connections(model, selected).usedBy.length} used by.`
    : ''

  return (
    <div ref={root} className="relative h-dvh w-full overflow-hidden bg-background text-foreground">
      <MapView
        ref={view}
        inputs={inputs}
        insets={insets}
        events={events}
        onReady={() => setReady(true)}
      />

      <p className="sr-only" role="status" aria-live="polite">
        {announcement || status}
      </p>

      {!ready ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <p className={cn('rounded-full px-4 py-2 text-sm text-muted-foreground', GLASS)}>
            Mapping…
          </p>
        </div>
      ) : null}

      <Breadcrumb model={model} chain={ancestors} onSelect={select} />

      {!leftOpen ? (
        <Button
          variant="secondary"
          size="sm"
          className={cn('absolute top-3 left-3 z-30', GLASS)}
          iconStart={<PanelLeft aria-hidden="true" />}
          onClick={() => setLeftOpen(true)}
        >
          Controls
        </Button>
      ) : null}

      {leftOpen && rootWidth > 0 ? <ControlsPanel m={m} legendInPanel={!docked} /> : null}

      {docked && rootWidth > 0 ? (
        <LegendDock
          model={model}
          styles={styles}
          vocabulary={vocabulary}
          left={dockLeft}
          right={dockRight}
        />
      ) : null}

      {node && detailsOpen && rootWidth > 0 ? (
        <FloatingPanel
          key="details"
          title={node.name}
          label="Details"
          initial={{
            x: Math.max(PANEL_GAP, rootWidth - DETAILS_WIDTH - PANEL_GAP),
            y: PANEL_GAP,
            width: DETAILS_WIDTH,
          }}
          resizeFrom="left"
          sheet="bottom"
          container={root}
          startReduced={desktop && !wide}
          onClose={() => setDetailsOpen(false)}
          reserveBottom="13rem"
          className={desktop ? undefined : 'bottom-9 max-h-[52%]'}
        >
          <DetailsContent
            model={model}
            styles={styles}
            node={selected}
            pinned={pinned.has(selected)}
            folded={collapsed.has(selected)}
            editorFolder={editorFolder}
            onSelect={(n) => {
              select(n)
              view.current?.flyToNode(n)
            }}
            onTogglePin={() =>
              pinned.has(selected) ? view.current?.unpin(selected) : view.current?.pin(selected)
            }
            onToggleFold={() => toggleFold(selected)}
            onTrace={startTrace}
          />
        </FloatingPanel>
      ) : null}

      {status ? (
        <p
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute top-16 left-1/2 z-40 max-w-[90%] -translate-x-1/2 rounded-full px-4 py-2 text-center text-sm',
            GLASS,
          )}
        >
          {status}
        </p>
      ) : null}

      <MapFooter builtAt={builtAt} rebuildCommand={rebuildCommand} />

      <Dialog
        open={helpOpen}
        onOpenChange={setHelpOpen}
        title="How to use the map"
        placement="center"
      >
        <HelpBody />
      </Dialog>
    </div>
  )
}
