'use client'

import { PanelLeft } from 'lucide-react'
import React, { useMemo } from 'react'

import { Button } from '@/platform/ui/Button'
import { Dialog } from '@/platform/ui/Dialog.client'

import { ControlsPanel } from './ControlsPanel.client'
import { DetailsContent } from './DetailsPanel.client'
import { FloatingPanel } from './FloatingPanel.client'
import { HelpBody } from './HelpBody'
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
    toggleFullscreen,
    model,
    styles,
    gapNodes,
    layerCounts,
    layout,
    setLayout,
    layersOn,
    setLayersOn,
    hiddenModules,
    setHiddenModules,
    collapsed,
    setCollapsed,
    selected,
    route,
    pinned,
    setPinned,
    query,
    setQuery,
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
    setEditorFolder,
    rootWidth,
    root,
    view,
    searchInput,
    desktop,
    reducedMotion,
    say,
    results,
    shownCount,
    matches,
    select,
    toggleFold,
    startTrace,
  } = m
  const inputs = useMemo(
    () => ({
      model,
      styles,
      layout,
      layersOn,
      hiddenModules,
      collapsed,
      selected,
      route,
      matches,
      gapNodes,
      motion: !reducedMotion,
    }),
    [
      model,
      styles,
      layout,
      layersOn,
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
  const insets = useMemo(
    () => ({
      left: desktop && leftOpen ? 368 : 0,
      right: desktop && detailsOpen && selected >= 0 ? 416 : 0,
      top: 0,
      bottom: 34,
    }),
    [desktop, leftOpen, detailsOpen, selected],
  )

  const events = useMemo(
    () => ({ onSelect: select, onToggleCollapse: toggleFold, onPinnedChange: setPinned }),
    [select, toggleFold],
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
          <p className="rounded-full border border-border bg-card/85 px-4 py-2 text-sm text-muted-foreground backdrop-blur-md">
            Mapping…
          </p>
        </div>
      ) : null}

      {ancestors.length > 0 ? (
        <nav
          aria-label="Where the selected part sits"
          className="pointer-events-none absolute top-3 left-1/2 z-20 hidden max-w-[calc(100%-46rem)] -translate-x-1/2 lg:block"
        >
          <ol className="pointer-events-auto flex flex-wrap items-center gap-x-1 rounded-full border border-border bg-card/85 px-3 py-1 text-xs backdrop-blur-md">
            {ancestors.map((at, i) => (
              <li key={at} className="flex items-center gap-1">
                {i > 0 ? (
                  <span aria-hidden="true" className="text-muted-foreground">
                    /
                  </span>
                ) : null}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto min-h-0 px-1.5 py-0.5 text-xs lg:min-h-0"
                  aria-current={i === ancestors.length - 1 ? 'location' : undefined}
                  onClick={() => select(at)}
                >
                  {model.nodes[at].name}
                </Button>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      {!leftOpen ? (
        <Button
          variant="secondary"
          size="sm"
          className="absolute top-3 left-3 z-30 bg-card/90 backdrop-blur-md"
          iconStart={<PanelLeft aria-hidden="true" />}
          onClick={() => setLeftOpen(true)}
        >
          Controls
        </Button>
      ) : null}

      {leftOpen && rootWidth > 0 ? <ControlsPanel m={m} /> : null}

      {node && detailsOpen && rootWidth > 0 ? (
        <FloatingPanel
          key="details"
          title={node.name}
          label="Details"
          initial={{ x: Math.max(12, rootWidth - 404), y: 12, width: 392 }}
          resizeFrom="left"
          sheet="bottom"
          container={root}
          onClose={() => setDetailsOpen(false)}
          className={desktop ? 'max-h-[calc(100%-13rem)]' : 'bottom-9 max-h-[52%]'}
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
              pinned.has(selected)
                ? view.current?.unpin(selected)
                : say('Drag the part to pin it where you drop it.')
            }
            onToggleFold={() => toggleFold(selected)}
            onTrace={startTrace}
          />
        </FloatingPanel>
      ) : null}

      {status ? (
        <p
          aria-hidden="true"
          className="pointer-events-none absolute bottom-12 left-1/2 z-40 max-w-[90%] -translate-x-1/2 rounded-full border border-border bg-popover px-4 py-2 text-center text-sm text-popover-foreground shadow-lg"
        >
          {status}
        </p>
      ) : null}

      <footer className="absolute inset-x-0 bottom-0 z-20 flex min-h-8 items-center gap-3 border-t border-border bg-card/90 px-3 py-1 text-xs text-muted-foreground backdrop-blur-md">
        <span className="min-w-0 flex-1 truncate">
          Built {builtAt}
          <span className="hidden sm:inline"> from the repository’s notes and code</span>
        </span>
        <span className="shrink-0">
          Rebuild:{' '}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
            {rebuildCommand}
          </code>
        </span>
      </footer>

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
