'use client'

import React from 'react'

import { FloatingPanel } from './FloatingPanel.client'
import { LeftPanel, type LeftPanelProps } from './LeftPanel.client'
import { controlsFoldKey, switchesKey } from './mapState'
import { MapTitle } from './MapTitle'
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
  const { view } = m
  const panel: LeftPanelProps = {
    m,
    onToggleLayer: (key, on) => m.setLayersOn((prev) => toggled(prev, key, on)),
    onFit: () => view.current?.fit(),
    onExpandAll: m.expandAll,
    onCollapseAll: m.closeAll,
    onUnpinAll: () => view.current?.unpinAll(),
    onEditorFolder: (folder) => {
      m.setEditorFolder(folder)
      window.localStorage.setItem(EDITOR_KEY, folder.trim())
    },
    legendInPanel,
  }
  const crowded =
    (m.selected >= 0 || m.picked !== null) &&
    m.detailsOpen &&
    (!m.desktop || m.rootWidth < CROWDED_WIDTH)
  return (
    <FloatingPanel
      title={
        <>
          <LogoMark />
          <MapTitle />
        </>
      }
      label="Map controls"
      initial={{ x: PANEL_GAP, y: PANEL_GAP, width: CONTROLS_WIDTH }}
      resizeFrom="right"
      sheet="top"
      container={m.root}
      onClose={() => m.setLeftOpen(false)}
      autoReduce={crowded}
      // a pick, Expand all or Collapse folds the controls at once; a switch once the reader leaves them
      foldable={crowded || !m.desktop}
      foldKey={controlsFoldKey(m.selectedId, m.drill.drillAll)}
      foldOnLeaveKey={switchesKey(m.drill.reveal)}
      startReduced={!m.desktop}
      reserveBottom={m.desktop ? FOOTER_ROOM : undefined}
      className={m.desktop ? undefined : 'max-h-[62%]'}
      summary={<SearchBlock m={m} />}
    >
      <LeftPanel {...panel} />
    </FloatingPanel>
  )
}
