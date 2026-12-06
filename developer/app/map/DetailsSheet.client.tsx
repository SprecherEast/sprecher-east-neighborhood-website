'use client'

import { Crosshair, GitBranch, Minimize2, Route as RouteIcon, SquareCode } from 'lucide-react'
import React, { useEffect, useMemo, useRef } from 'react'

import { Badge } from '@/platform/ui/Badge'
import { Button } from '@/platform/ui/Button'

import { HubBody, PartBody, type BodyActions } from './DetailsBody'
import { partDetails } from './details'
import { areaDetails, domainDetails, rootDetails } from './detailsHubs'
import { FloatingPanel } from './FloatingPanel.client'
import { ToBuildSection, ToRemoveSection } from './LayerSections'
import { Legends } from './Legends.client'
import { editorUrl, githubUrl } from './links'
import { DETAILS_WIDTH, PANEL_GAP } from './panelFrame'
import { COARSE_TARGET } from './touch'
import type { MapState } from './useMapState'
import { ROOT_ID } from './view'

const chip = {
  variant: 'secondary',
  size: 'sm',
  className: `rounded-full px-[9px] py-[5px] text-xs ${COARSE_TARGET}`,
} as const

/** What the panel shows: the selected part, else the picked root, domain or area. */
function useShown(m: MapState) {
  const { model, clusters, tree, selected, picked } = m
  return useMemo(() => {
    if (selected >= 0)
      return { kind: 'part' as const, d: partDetails(model, clusters, tree, selected) }
    if (picked === ROOT_ID) return { kind: 'hub' as const, d: rootDetails(model, clusters, tree) }
    if (picked?.startsWith('m:'))
      return { kind: 'hub' as const, d: domainDetails(model, clusters, tree, picked.slice(2)) }
    if (picked?.startsWith('c:'))
      return { kind: 'hub' as const, d: areaDetails(model, clusters, tree, picked.slice(2)) }
    return null
  }, [model, clusters, tree, selected, picked])
}

/**
 * The details panel, its sections by what is shown (`details.ts`, `detailsHubs.ts`): chips for its kind and
 * domain, its summary and its actions at the top, then only the sections that have something in them. Floating,
 * draggable and resizable on a wide screen, a bottom sheet on a phone. Where the legend cannot dock along the
 * bottom (`legend`), a short one stays in view at its foot.
 */
export function DetailsSheet({ m, legend }: { m: MapState; legend: boolean }) {
  const shown = useShown(m)
  // a new pick starts at the top of the details, not where the last one was scrolled to
  const top = useRef<HTMLDivElement>(null)
  const pickedId = m.selectedId
  useEffect(() => {
    top.current?.closest('.overflow-y-auto')?.scrollTo?.({ top: 0 })
  }, [pickedId])
  if (!shown) return null
  const { model, selected, picked } = m
  const repo = model.graph.repository
  const id = selected >= 0 ? `p${selected}` : (picked ?? ROOT_ID)
  const node = selected >= 0 ? model.nodes[selected] : null
  const areaNote = picked?.startsWith('c:') ? m.tree.areaPart.get(picked.slice(2)) : undefined
  const file = node?.path ?? (areaNote !== undefined ? model.nodes[areaNote].path : '')
  const checkout = file ? editorUrl(m.editorFolder, file) : null
  const actions: BodyActions = {
    onSelect: m.select,
    onHoverPart: m.hoverPart,
    onOpen: (target) => {
      const key = target.slice(2)
      const level = target.startsWith('m:') ? 'module' : 'cluster'
      m.revealNode({
        id: target,
        level,
        part: -1,
        module: level === 'module' ? key : '',
        cluster: level === 'cluster' ? key : '',
      })
    },
    issueUrl: (n) => `https://github.com/${repo.owner}/${repo.name}/issues/${n}`,
    colours: m.areaColours,
  }
  return (
    <FloatingPanel
      key="details"
      // a long name wraps onto a second line instead of being cut off mid-word
      title={
        <span className="line-clamp-2 min-w-0 text-[19px] leading-tight font-[650] break-words">
          {shown.d.title}
        </span>
      }
      label="Details"
      initial={{
        x: Math.max(PANEL_GAP, m.rootWidth - DETAILS_WIDTH - PANEL_GAP),
        y: PANEL_GAP,
        width: DETAILS_WIDTH,
      }}
      resizeFrom="left"
      sheet="bottom"
      container={m.root}
      startReduced={m.desktop && !m.wide}
      onClose={() => m.setDetailsOpen(false)}
      reserveBottom="2.75rem"
      className={m.desktop ? 'map-details-in' : 'bottom-10 max-h-[46%]'}
    >
      <div ref={top} className="flex flex-col gap-5 px-[18px] pt-3 pb-[18px]">
        <header className="flex flex-col gap-2.5">
          <ul className="flex flex-wrap gap-1.5">
            {shown.d.chips.map((text, i) => (
              <li key={text}>
                <Badge
                  variant={i === 0 ? 'official' : 'outline'}
                  size="xs"
                  className="text-[10.5px] tracking-wider uppercase"
                >
                  {text}
                </Badge>
              </li>
            ))}
          </ul>
          {shown.d.summary ? (
            <p className="text-sm leading-relaxed text-foreground">{shown.d.summary}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              {...chip}
              iconStart={<Crosshair aria-hidden="true" />}
              onClick={() => m.view.current?.center(id)}
            >
              Center
            </Button>
            {node ? (
              <Button {...chip} iconStart={<RouteIcon aria-hidden="true" />} onClick={m.startTrace}>
                Trace path…
              </Button>
            ) : (
              <Button {...chip} iconStart={<Minimize2 aria-hidden="true" />} onClick={m.closeAll}>
                Collapse
              </Button>
            )}
            {checkout ? (
              <Button {...chip} href={checkout} iconStart={<SquareCode aria-hidden="true" />}>
                Open in editor
              </Button>
            ) : null}
            {file ? (
              <Button
                {...chip}
                href={githubUrl(repo, file)}
                external
                iconStart={<GitBranch aria-hidden="true" />}
              >
                GitHub
              </Button>
            ) : null}
          </div>
        </header>
        {shown.kind === 'part' ? (
          <PartBody d={shown.d} a={actions} />
        ) : (
          <HubBody
            d={shown.d}
            a={actions}
            layers={
              picked && picked !== ROOT_ID ? (
                <>
                  {m.layersOn.has('to-remove') ? (
                    <ToRemoveSection
                      findings={m.layerIndex.findingsFor(picked)}
                      ports={m.layerIndex.portsFor(picked)}
                      ruleTitles={model.graph.ruleTitles ?? {}}
                    />
                  ) : null}
                  {m.layersOn.has('to-build') ? (
                    <ToBuildSection
                      ports={m.layerIndex.portsFor(picked)}
                      partOf={(id) => model.index.get(id)}
                      onSelect={actions.onSelect}
                    />
                  ) : null}
                </>
              ) : null
            }
          />
        )}
      </div>
      {legend ? (
        <div className="sticky bottom-0 border-t border-border/50 bg-card px-4 py-2">
          <Legends model={model} styles={m.styles} vocabulary={m.vocabulary} layout="compact" />
        </div>
      ) : null}
    </FloatingPanel>
  )
}
