import React from 'react'

import { byType, contentsOf } from './contents'
import { ContentSections } from './ContentSections'
import { areaTree } from './disclosure'
import { editorUrl, githubUrl } from './links'
import type { MapState } from './useMapState'

/**
 * MOCKUP (#1708): what the shown node holds, listed in its details: an area (or a group folded onto its one area)
 * what it opens to (its layers, notes, pages, groups); a folded group its parts; a part its sections, libraries or
 * the parts folded inside it. Each with links to open the file in GitHub and in VS Code.
 */
export function NodeContents({
  m,
  kind,
  members,
}: {
  m: MapState
  kind: string
  members: readonly number[]
}) {
  const { model, clusters, tree, selected, picked } = m
  const ownArea = selected >= 0 ? clusters.clusterOf[selected] : ''
  const ownNote = selected >= 0 && tree.areaPart.get(ownArea) === selected
  const folded = picked?.startsWith('m:')
    ? tree.domains.find(
        (d) =>
          d.key === picked.slice(2) && d.clusters.length === 1 && tree.folded.has(d.clusters[0]),
      )?.clusters[0]
    : undefined
  const area = ownNote ? ownArea : picked?.startsWith('c:') ? picked.slice(2) : folded
  const groups =
    (kind === 'hub' || ownNote) && area
      ? byType(
          model,
          areaTree(model, clusters, tree, area, m.drill.reveal).childrenOf.get(-1) ?? [],
          'top:',
          clusters.byKey.get(area)?.label,
        )
      : kind === 'fold'
        ? byType(model, members, '', clusters.byKey.get(clusters.clusterOf[members[0]])?.label)
        : kind === 'part'
          ? contentsOf(model, clusters, selected)
          : []
  if (groups.length === 0) return null
  const repo = model.graph.repository
  // a section opens at its heading: the anchor follows the file's page on GitHub
  const links = (path: string) => {
    const [file, anchor] = path.split('#')
    return {
      github: githubUrl(repo, file) + (anchor ? `#${anchor}` : ''),
      editor: editorUrl(m.editorFolder, file),
    }
  }
  return <ContentSections groups={groups} links={links} onSelect={m.select} onHover={m.hoverPart} />
}
