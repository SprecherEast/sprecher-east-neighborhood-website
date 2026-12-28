'use client'

import { PanelLeft } from 'lucide-react'
import React from 'react'

import { cn } from '@/platform/ui/cn'
import { Button } from '@/platform/ui/Button'
import { Dialog } from '@/platform/ui/Dialog.client'
import { GLASS_SURFACE as GLASS } from '@/platform/ui/glassSurface'

import { Breadcrumb } from './Breadcrumb'
import { ControlsPanel } from './ControlsPanel.client'
import { DetailsSheet } from './DetailsSheet.client'
import { HelpBody } from './HelpBody'
import { LegendDock } from './LegendDock.client'
import { connections } from './links'
import { MapFooter } from './MapFooter'
import { MapView } from './MapView.client'
import { MINIMAP_REACH } from './Minimap.client'
import { overviewShown } from './minimap'
import { BREADCRUMB_FLOATS } from './panelFrame'
import type { MapGraph } from './types'
import { useFraming } from './useFraming'
import { useMapKeyboard } from './useMapKeyboard'
import { PHONE_PX } from './useMediaQuery'
import { useMapState } from './useMapState'
import { COARSE_TARGET } from './touch'
import { drillKey } from './mapState'

export type SystemMapProps = {
  graph: MapGraph
  /** When the page was built (ISO date), and the command that builds it again */
  builtAt: string
  rebuildCommand: string
}

/** The system map page: the graph with its panels, the breadcrumb, the legend and the keyboard. */
export function SystemMap({ graph, builtAt, rebuildCommand }: SystemMapProps) {
  const m = useMapState(graph)
  useMapKeyboard(m)
  const { model, selected, root, rootWidth } = m

  const { insets, docked, dockLeft, dockRight, roomKey } = useFraming({
    desktop: m.desktop,
    wide: m.wide,
    leftOpen: m.leftOpen,
    detailsOpen: m.detailsOpen,
    selected: m.selectedId,
    rootWidth,
    root,
  })

  const node = selected >= 0 ? model.nodes[selected] : null
  const links = node ? connections(model, selected) : null
  const announcement = node
    ? `${node.name}, ${node.type.replace(/-/g, ' ')}. Uses ${links?.uses.length}, used by ${links?.usedBy.length}.`
    : ''

  return (
    // the map follows the site's light or dark mode; map.css recolours the kit inside it with the map tokens
    <div
      ref={root}
      className="map-root relative h-[calc(100dvh-var(--header-height))] w-full overflow-hidden bg-background text-foreground"
    >
      {/* the glow sits at the 65% across and 35% down the drawing, between the panels, not of the whole page */}
      <div
        aria-hidden="true"
        data-map-backdrop
        style={
          {
            '--glow-x': `calc(${insets.left}px + (100% - ${insets.left + insets.right}px) * 0.65)`,
            '--glow-y': `calc(${insets.top}px + (100% - ${insets.top + insets.bottom}px) * 0.35)`,
          } as React.CSSProperties
        }
        className="map-backdrop pointer-events-none absolute inset-0"
      />
      <MapView
        ref={m.view}
        model={model}
        palette={m.palette}
        areas={m.areaColours}
        view={m.shown}
        dimension={m.dimension}
        layout={m.layout}
        styles={m.styles}
        focus={m.focus}
        framing={m.framing}
        selectedId={m.selectedId}
        hoveredId={m.hoveredShown}
        drill={drillKey({ ...m.drill, open: m.open, hidden: m.hidden })}
        motion={!m.reducedMotion}
        overview={overviewShown({
          dimension: m.dimension,
          desktop: m.desktop,
          detailsOpen: Boolean((node || m.picked) && m.detailsOpen),
        })}
        keepDropped={m.keepDropped}
        insets={insets}
        roomKey={roomKey}
        onNodeClick={m.pickNode}
        onNodeDoubleClick={m.openNode}
        onBackgroundClick={m.clearSelection}
        onLinkClick={(link) => {
          // A layer line shows its rules and files in the details
          if (!link.edges) return
          m.clearSelection()
          m.setPicked(`l:${link.key}`)
          m.setDetailsOpen(true)
        }}
        onHover={m.setHovered}
        onPinnedCount={m.setPinnedCount}
        onReady={() => m.setReady(true)}
      />

      <p className="sr-only" role="status" aria-live="polite">
        {announcement || m.status}
      </p>

      {!m.ready ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <p className={cn('rounded-full px-4 py-2 text-sm text-muted-foreground', GLASS)}>
            Mapping…
          </p>
        </div>
      ) : null}

      {rootWidth >= BREADCRUMB_FLOATS ? <Breadcrumb m={m} placement="floating" /> : null}

      {!m.leftOpen ? (
        <Button
          variant="secondary"
          size="sm"
          data-map-overlay
          className={cn('absolute top-3 left-3 z-30', COARSE_TARGET, GLASS)}
          iconStart={<PanelLeft aria-hidden="true" />}
          onClick={() => m.setLeftOpen(true)}
        >
          Controls
        </Button>
      ) : null}

      {m.leftOpen && rootWidth > 0 ? <ControlsPanel m={m} legendInPanel={!docked} /> : null}

      {docked && rootWidth > 0 ? (
        <LegendDock
          model={model}
          styles={m.styles}
          vocabulary={m.vocabulary}
          layersOn={m.layersOn}
          left={dockLeft}
          // the overview sits at the bottom right of a flat map from 48rem: the legend keeps clear of it
          right={dockRight + (m.dimension === '2d' && rootWidth >= PHONE_PX ? MINIMAP_REACH : 0)}
        />
      ) : null}

      {(node || m.picked) && m.detailsOpen && rootWidth > 0 ? (
        <DetailsSheet m={m} legend={!docked} />
      ) : null}

      {m.status ? (
        <p
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute top-16 left-1/2 z-40 max-w-[90%] -translate-x-1/2 rounded-full px-4 py-2 text-center text-sm',
            GLASS,
          )}
        >
          {m.status}
        </p>
      ) : null}

      <MapFooter builtAt={builtAt} rebuildCommand={rebuildCommand} />

      <Dialog
        open={m.helpOpen}
        onOpenChange={m.setHelpOpen}
        title="How to use the map"
        placement="center"
      >
        <HelpBody />
      </Dialog>
    </div>
  )
}
