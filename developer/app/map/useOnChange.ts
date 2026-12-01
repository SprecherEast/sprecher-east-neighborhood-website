import { useEffect, useRef } from 'react'

/** Calls `fn` after each render in which `key` differs from the last one; never on the first render. */
export function useOnChange(key: string, fn: () => void) {
  const was = useRef(key)
  useEffect(() => {
    if (was.current === key) return
    was.current = key
    fn()
  }, [key, fn])
}
