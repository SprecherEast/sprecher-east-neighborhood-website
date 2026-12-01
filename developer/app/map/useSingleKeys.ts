import { useCallback, useEffect, useState } from 'react'

/** Where the reader's choice to turn the single-key shortcuts off is kept, across visits. */
export const SINGLE_KEYS_KEY = 'sprecher-east-map-single-keys'

/**
 * Whether the single-key shortcuts (`singleCharacter`) are on: on by default, and turned off by the reader
 * (WCAG 2.1.4), the choice remembered in this browser.
 */
export function useSingleKeys() {
  const [on, setOn] = useState(true)
  useEffect(() => {
    setOn(window.localStorage.getItem(SINGLE_KEYS_KEY) !== 'off')
  }, [])
  const set = useCallback((next: boolean) => {
    setOn(next)
    if (next) window.localStorage.removeItem(SINGLE_KEYS_KEY)
    else window.localStorage.setItem(SINGLE_KEYS_KEY, 'off')
  }, [])
  return [on, set] as const
}
