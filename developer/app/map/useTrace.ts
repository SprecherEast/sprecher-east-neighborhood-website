import { useCallback, useMemo, useState } from 'react'

import type { MapModel } from './model'
import { shortestPath, type Route } from './path'

/**
 * Path tracing: from the selected part, the next part picked ends the route, which is found, announced and
 * revealed: each stop opens its area, and the view draws every stop while the route stands (`forcedParts`).
 */
export function useTrace(
  model: MapModel,
  say: (text: string) => void,
  show: (part: number) => void,
) {
  const [from, setFrom] = useState(-1)
  const [route, setRoute] = useState<Route | null>(null)

  const start = useCallback(
    (selected: number) => {
      if (selected < 0) {
        say('Select a part first, then press T to trace a path from it.')
        return
      }
      setRoute(null)
      setFrom(selected)
      say(`Tracing from ${model.nodes[selected].name}. Pick the other end.`)
    },
    [model, say],
  )

  const picked = useCallback(
    (part: number) => {
      if (from < 0 || from === part) return
      const found = shortestPath(model, from, part)
      setRoute(found)
      setFrom(-1)
      say(
        found
          ? `Path found: ${found.edges.length} step${found.edges.length === 1 ? '' : 's'}.`
          : 'No path between those two parts.',
      )
      for (const stop of found?.nodes ?? []) show(stop)
    },
    [from, model, say, show],
  )

  const clear = useCallback(() => {
    setFrom(-1)
    setRoute(null)
  }, [])

  return useMemo(() => ({ route, start, picked, clear }), [route, start, picked, clear])
}
