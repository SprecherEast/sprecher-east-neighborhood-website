'use client'

import React from 'react'

import { FloatingPanel } from './FloatingPanel.client'
import { LeftPanel } from './LeftPanel.client'
import { collapseAllNodes, soloModules } from './mapState'
import { EDITOR_KEY, type MapState } from './useMapState'

/** The controls panel: the page's state and actions handed to `LeftPanel`, inside a panel that can be moved and closed. */
export function ControlsPanel({ m }: { m: MapState }) {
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
  } = m
  const node = selected >= 0 ? model.nodes[selected] : null
  return (
    <FloatingPanel
      title="System map"
      label="Map controls"
      initial={{ x: 12, y: 12, width: 344 }}
      resizeFrom="right"
      sheet="top"
      container={root}
      onClose={() => setLeftOpen(false)}
      autoReduce={!desktop && node !== null && detailsOpen}
      startReduced={!desktop}
      className={desktop ? 'max-h-[calc(100%-3.5rem)]' : 'max-h-[50%]'}
    >
      <LeftPanel
        model={model}
        styles={styles}
        layout={layout}
        onLayout={setLayout}
        layersOn={layersOn}
        onToggleLayer={(key, on) =>
          setLayersOn((prev) => {
            const next = new Set(prev)
            if (on) next.add(key)
            else next.delete(key)
            return next
          })
        }
        layerCounts={layerCounts}
        hiddenModules={hiddenModules}
        onToggleModule={(key, on) =>
          setHiddenModules((prev) => {
            const next = new Set(prev)
            if (on) next.delete(key)
            else next.add(key)
            return next
          })
        }
        onSoloModule={(key) => setHiddenModules(soloModules(model, key))}
        onShowAllModules={() => setHiddenModules(new Set())}
        query={query}
        onQuery={setQuery}
        results={results}
        onPick={(n) => {
          select(n)
          view.current?.flyToNode(n)
        }}
        shown={shownCount}
        pinnedCount={pinned.size}
        onFit={() => view.current?.fit()}
        onExpandAll={() => setCollapsed(new Set())}
        onCollapseAll={() => setCollapsed(collapseAllNodes(model))}
        onUnpinAll={() => view.current?.unpinAll()}
        onFullscreen={toggleFullscreen}
        onHelp={() => setHelpOpen(true)}
        onDataView={() => {
          setLayersOn(new Set(['structure', 'data'].filter((k) => layerCounts.has(k))))
          setCollapsed(new Set())
          say(
            'Showing the data model: content types, their fields that point at each other, and the Admin screens.',
          )
        }}
        editorFolder={editorFolder}
        onEditorFolder={(folder) => {
          setEditorFolder(folder)
          window.localStorage.setItem(EDITOR_KEY, folder.trim())
        }}
        searchRef={searchInput}
      />
    </FloatingPanel>
  )
}
