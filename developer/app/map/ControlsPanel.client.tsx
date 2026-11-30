'use client'

import React from 'react'

import { FloatingPanel } from './FloatingPanel.client'
import { LeftPanel, type LeftPanelProps } from './LeftPanel.client'
import { dataClusters, soloClusters } from './mapState'
import { CONTROLS_WIDTH, CROWDED_WIDTH, FOOTER_ROOM, PANEL_GAP } from './panelFrame'
import { SearchBlock } from './SearchBlock.client'
import { LogoMark } from './Swatches'
import { EDITOR_KEY, type MapState } from './useMapState'

const toggled = <T,>(set: ReadonlySet<T>, key: T, on: boolean) => {
  const next = new Set(set)
  if (on) next.add(key)
  else next.delete(key)
  return next
}

/** The controls panel: the page's state and actions handed to `LeftPanel`, inside a panel that can be moved and closed. */
export function ControlsPanel({ m, legendInPanel }: { m: MapState; legendInPanel: boolean }) {
  const { model, clusters, view } = m
  const panel: LeftPanelProps = {
    m,
    onToggleLayer: (key, on) => m.setLayersOn((prev) => toggled(prev, key, on)),
    onToggleCluster: (key, on) => m.setHidden((prev) => toggled(prev, key, !on)),
    onSoloCluster: (key) => m.setHidden(soloClusters(clusters, key)),
    onShowAllClusters: () => m.setHidden(new Set()),
    onFit: () => view.current?.fit(),
    onExpandAll: () => m.setOpen(new Set(clusters.list.map((c) => c.key))),
    onCollapseAll: m.closeAll,
    onUnpinAll: () => view.current?.unpinAll(),
    onDataView: () => {
      m.setLayersOn(new Set(['structure', 'data'].filter((k) => m.layerCounts.has(k))))
      m.setOpen(dataClusters(model, clusters))
      m.say('Showing the data model: the areas with content types, and the fields that link them.')
    },
    onEditorFolder: (folder) => {
      m.setEditorFolder(folder)
      window.localStorage.setItem(EDITOR_KEY, folder.trim())
    },
    legendInPanel,
  }
  const crowded = m.selected >= 0 && m.detailsOpen && (!m.desktop || m.rootWidth < CROWDED_WIDTH)
  return (
    <FloatingPanel
      title={
        <>
          <LogoMark />
          System map
        </>
      }
      label="Map controls"
      initial={{ x: PANEL_GAP, y: PANEL_GAP, width: CONTROLS_WIDTH }}
      resizeFrom="right"
      sheet="top"
      container={m.root}
      onClose={() => m.setLeftOpen(false)}
      autoReduce={crowded}
      startReduced={!m.desktop}
      reserveBottom={m.desktop ? FOOTER_ROOM : undefined}
      className={m.desktop ? undefined : 'max-h-[62%]'}
      summary={<SearchBlock m={m} />}
    >
      <LeftPanel {...panel} />
    </FloatingPanel>
  )
}
