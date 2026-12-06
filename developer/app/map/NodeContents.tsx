import React from 'react'

import { byType, contentsOf } from './contents'
import { ContentSections } from './ContentSections'
import { areaTree } from './disclosure'
import { FOUNDATION_ID, foundationOf, libraryCategoriesOf } from './foundation'
import { categoryGroup, foundationContents, foundationRow } from './foundationContents'
import { editorUrl, githubUrl } from './links'
import type { MapState } from './useMapState'

/**
 * What the shown node holds, listed in its details: an area (or a group folded onto its one area) what it opens to
 * (its layers, notes, pages, groups); a folded group its parts; a part its sections, libraries or the parts folded
 * inside it; the foundation its libraries and who uses them; a group, besides, the library categories it uses. Each with links to open the file in GitHub and in VS Code.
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
  const domain = picked?.startsWith('m:') ? picked.slice(2) : undefined
  const uses = domain ? libraryCategoriesOf(model, clusters, tree, domain) : []
  // an area drawn as its one document (a group with nothing else to open) lists that document's sections
  const lone = area === undefined ? undefined : tree.lifted.get(area)
  const groups =
    kind === 'foundation'
      ? foundationContents(model, clusters, tree)
      : kind === 'hub' && lone !== undefined
        ? contentsOf(model, clusters, lone)
        : (kind === 'hub' || ownNote) && area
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
  // the area that holds the foundation lists it first among its categories, as it is drawn
  const f = foundationOf(model)
  if (area !== undefined && area === f.area && kind === 'hub' && groups.length > 0)
    groups[0] = {
      ...groups[0],
      items: [foundationRow(`${f.members.length} libraries`), ...groups[0].items],
    }
  // a group lists the library categories its parts use (the owner's decision of 2026-12-06 on #1753)
  if (uses.length > 0) groups.push(categoryGroup(model, uses))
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
  // the foundation is the one node a row picks that is no part of the graph
  const onOpen = (id: string) =>
    m.revealNode({
      id,
      level: 'part',
      part: -1,
      module: '',
      cluster: id === FOUNDATION_ID ? f.area : '',
    })
  return (
    <ContentSections
      groups={groups}
      links={links}
      onSelect={m.select}
      onOpen={onOpen}
      onHover={m.hoverPart}
    />
  )
}
