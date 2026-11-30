'use client'

import React from 'react'

import { FloatingPanel } from './FloatingPanel.client'
import { LeftPanel, SearchBlock, type LeftPanelProps } from './LeftPanel.client'
import { collapseAllNodes, soloModules } from './mapState'
import { CONTROLS_WIDTH, CROWDED_WIDTH, FOOTER_ROOM, PANEL_GAP } from './panelFrame'
import { LogoMark } from './Swatches'
import { EDITOR_KEY, type MapState } from './useMapState'

/** The controls panel: the page's state and actions handed to `LeftPanel`, inside a panel that can be moved and closed. */
export function ControlsPanel({ m, legendInPanel }: { m: MapState; legendInPanel: boolean }) {
  const {
    model,
    styles,
    layout,
    setLayout,
    layersOn,
    setLayersOn,
    layerCounts,
    hiddenModules,
    setHiddenModules,
    query,
    setQuery,
    results,
    select,
    view,
    shownCount,
    pinned,
    setCollapsed,
    toggleFullscreen,
    setHelpOpen,
    say,
    editorFolder,
    setEditorFolder,
    searchInput,
    setLeftOpen,
    root,
    desktop,
    selected,
    detailsOpen,
    vocabulary,
    rootWidth,
    keepDropped,
    setKeepDropped,
  } = m
  const node = selected >= 0 ? model.nodes[selected] : null
  const panel: LeftPanelProps = {
    model: model,
    styles: styles,
    layout: layout,
    onLayout: setLayout,
    layersOn: layersOn,
    onToggleLayer: (key, on) =>
      setLayersOn((prev) => {
        const next = new Set(prev)
        if (on) next.add(key)
        else next.delete(key)
        return next
      }),
    layerCounts: layerCounts,
    hiddenModules: hiddenModules,
    onToggleModule: (key, on) =>
      setHiddenModules((prev) => {
        const next = new Set(prev)
        if (on) next.delete(key)
        else next.add(key)
        return next
      }),
    onSoloModule: (key) => setHiddenModules(soloModules(model, key)),
    onShowAllModules: () => setHiddenModules(new Set()),
    query: query,
    onQuery: setQuery,
    results: results,
    onPick: (n) => {
      select(n)
      view.current?.flyToNode(n)
    },
    shown: shownCount,
    pinnedCount: pinned.size,
    onFit: () => view.current?.fit(),
    onExpandAll: () => setCollapsed(new Set()),
    onCollapseAll: () => setCollapsed(collapseAllNodes(model)),
    onUnpinAll: () => view.current?.unpinAll(),
    keepDropped,
    onKeepDropped: setKeepDropped,
    onFullscreen: toggleFullscreen,
    onHelp: () => setHelpOpen(true),
    onDataView: () => {
      setLayersOn(new Set(['structure', 'data'].filter((k) => layerCounts.has(k))))
      setCollapsed(new Set())
      say(
        'Showing the data model: content types, their fields that point at each other, and the Admin screens.',
      )
    },
    editorFolder: editorFolder,
    onEditorFolder: (folder) => {
      setEditorFolder(folder)
      window.localStorage.setItem(EDITOR_KEY, folder.trim())
    },
    searchRef: searchInput,
    vocabulary: vocabulary,
    legendInPanel,
  }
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
      container={root}
      onClose={() => setLeftOpen(false)}
      autoReduce={node !== null && detailsOpen && (!desktop || rootWidth < CROWDED_WIDTH)}
      startReduced={!desktop}
      reserveBottom={desktop ? FOOTER_ROOM : undefined}
      className={desktop ? undefined : 'max-h-[60%]'}
      summary={<SearchBlock {...panel} />}
    >
      <LeftPanel {...panel} />
    </FloatingPanel>
  )
}
