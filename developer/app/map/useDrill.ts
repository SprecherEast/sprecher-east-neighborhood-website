import { useCallback, useEffect, useMemo, useState } from 'react'

import type { Clusters } from './clusters'
import { domainsToAreas, type Hierarchy } from './domains'
import { REVEAL_NONE, type Reveal } from './reveal'
import type { View, ViewNode } from './view'

const empty = () => new Set<string>()
const toggled = (set: ReadonlySet<string>, key: string) => {
  const next = new Set(set)
  if (!next.delete(key)) next.add(key)
  return next
}

/**
 * How far the map is opened, and the actions on it: the root, the domains and the areas that show what they hold,
 * the areas switched off, and whether the endpoints and tables are drawn. MOCKUP (#1708): opens with the root open and
 * every domain closed, so the eight groups show alone; Expand all opens every domain to its areas.
 */
export function useDrill(clusters: Clusters, tree: Hierarchy) {
  const [rootOpen, setRootOpen] = useState(true)
  // MOCKUP (#1708): the map opens on the eight groups alone; a group opens to its areas (Expand all opens them all)
  const [modulesOpen, setModulesOpen] = useState<ReadonlySet<string>>(empty)
  const [open, setOpen] = useState<ReadonlySet<string>>(empty)
  const [hidden, setHidden] = useState<ReadonlySet<string>>(empty)
  const [reveal, setReveal] = useState<Reveal>(REVEAL_NONE)
  // MOCKUP (#1708): the parts opened one level (a layer or a folder whose parts are folded inside it)
  const [partsOpen, setPartsOpen] = useState<ReadonlySet<number>>(() => new Set<number>())

  // MOCKUP (#1708): the folded groups opened one level, by their node's id
  const [foldsOpen, setFoldsOpen] = useState<ReadonlySet<string>>(empty)

  /** MOCKUP (#1708): keeps open the parts and folded groups a selection opened on its way, once they are shown. */
  const keep = useCallback((parts: readonly number[], folds: readonly string[]) => {
    if (parts.length > 0) setPartsOpen((was) => new Set([...was, ...parts]))
    if (folds.length > 0) setFoldsOpen((was) => new Set([...was, ...folds]))
  }, [])

  /** Opens a part one level, or closes it again. */
  const togglePart = useCallback((part: number) => {
    setPartsOpen((was) => {
      const next = new Set(was)
      if (!next.delete(part)) next.add(part)
      return next
    })
  }, [])

  /** Opens a collapsed node, or closes an open one (with everything opened inside it). */
  const toggleNode = useCallback(
    (node: Pick<ViewNode, 'level' | 'module' | 'cluster'> & { id?: string; part?: number }) => {
      if (node.level === 'root') {
        setRootOpen((was) => !was)
        return
      }
      if (node.level === 'module') {
        setModulesOpen((was) => toggled(was, node.module))
        const inside = new Set(tree.domains.find((d) => d.key === node.module)?.clusters ?? [])
        setOpen((was) => new Set([...was].filter((k) => !inside.has(k))))
        return
      }
      if (node.level === 'cluster') setOpen((was) => toggled(was, node.cluster))
      // MOCKUP (#1708): a folded group or a part with parts inside opens one level, or closes again
      if (node.level === 'part' && node.id?.startsWith('f:'))
        setFoldsOpen((was) => toggled(was, node.id as string))
      if (node.level === 'part' && (node.part ?? -1) >= 0) togglePart(node.part as number)
    },
    [tree, togglePart],
  )

  // how many times Expand all or Collapse was asked for, so the controls fold on each (`controlsFoldKey`)
  const [drillAll, setDrillAll] = useState(0)

  /** Opens everything down to the areas: the root and every domain but one folded onto its one area. */
  const expandAll = useCallback(() => {
    setRootOpen(true)
    setModulesOpen(domainsToAreas(tree))
    setDrillAll((n) => n + 1)
  }, [tree])

  /** Back to the root with its domains, every domain and area closed. */
  const collapseAll = useCallback(() => {
    setRootOpen(true)
    setModulesOpen(empty())
    setOpen(empty())
    setPartsOpen(new Set<number>())
    setFoldsOpen(empty())
    setDrillAll((n) => n + 1)
  }, [])

  /** Opens the way down to a part, and switches its area on, so it is drawn. */
  const showPart = useCallback(
    (cluster: string) => {
      setRootOpen(true)
      const domain = tree.domainOf.get(cluster) ?? ''
      setModulesOpen((was) => (was.has(domain) ? was : new Set([...was, domain])))
      setOpen((was) => (was.has(cluster) ? was : new Set([...was, cluster])))
      setHidden((was) => (was.has(cluster) ? new Set([...was].filter((k) => k !== cluster)) : was))
    },
    [tree],
  )

  /** Opens the root, and the domain `key` when there is one (the root's or a group's own node picked). */
  const showHub = useCallback((domain?: string) => {
    setRootOpen(true)
    if (domain) setModulesOpen((was) => (was.has(domain) ? was : new Set([...was, domain])))
  }, [])

  /** Shows one domain alone (its areas on, the others off), or every domain again when it is already alone. */
  const soloModule = useCallback(
    (key: string) => {
      const own = new Set(tree.domains.find((d) => d.key === key)?.clusters ?? [])
      const others = clusters.list.map((c) => c.key).filter((k) => !own.has(k))
      setHidden((was) =>
        others.every((k) => was.has(k)) && [...own].every((k) => !was.has(k))
          ? empty()
          : new Set(others),
      )
    },
    [clusters, tree],
  )

  /** Switches one domain's areas off, or on again. */
  const toggleModule = useCallback(
    (key: string) => {
      const own = tree.domains.find((d) => d.key === key)?.clusters ?? []
      setHidden((was) => {
        const off = own.every((k) => was.has(k))
        const next = new Set(was)
        for (const k of own) {
          if (off) next.delete(k)
          else next.add(k)
        }
        return next
      })
    },
    [tree],
  )

  return useMemo(
    () => ({
      rootOpen,
      modulesOpen,
      open,
      setOpen,
      hidden,
      setHidden,
      reveal,
      setReveal,
      partsOpen,
      foldsOpen,
      keep,
      togglePart,
      toggleNode,
      expandAll,
      collapseAll,
      drillAll,
      showPart,
      showHub,
      soloModule,
      toggleModule,
    }),
    [
      rootOpen,
      modulesOpen,
      open,
      hidden,
      reveal,
      partsOpen,
      foldsOpen,
      keep,
      togglePart,
      toggleNode,
      expandAll,
      collapseAll,
      drillAll,
      showPart,
      showHub,
      soloModule,
      toggleModule,
    ],
  )
}

/**
 * MOCKUP (#1708): the way a selection opened (a part or a folded group opened only to show it) stays open once
 * shown, so it does not close when the selection moves on, and a click on it does not fold it away.
 */
export function useKeepWay(
  shown: View,
  keep: (parts: readonly number[], folds: readonly string[]) => void,
) {
  useEffect(() => {
    const kept = shown.nodes.filter((n) => n.opensFor)
    if (kept.length > 0)
      keep(
        kept.filter((n) => n.part >= 0).map((n) => n.part),
        kept.filter((n) => n.part < 0).map((n) => n.id),
      )
  }, [shown, keep])
}
