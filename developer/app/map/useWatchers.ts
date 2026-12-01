import { useCallback, useMemo, useRef } from 'react'

/** A set of listeners: `subscribe` adds one and gives back its removal, `notify` calls them all. */
export function useWatchers() {
  const watchers = useRef(new Set<() => void>())
  const subscribe = useCallback((listener: () => void) => {
    const set = watchers.current
    set.add(listener)
    return () => void set.delete(listener)
  }, [])
  const notify = useCallback(() => watchers.current.forEach((listener) => listener()), [])
  return useMemo(() => ({ subscribe, notify }), [subscribe, notify])
}
