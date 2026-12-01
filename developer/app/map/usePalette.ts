import { useEffect, useState, type RefObject } from 'react'

import { readPagePalette, type Palette } from './palette'

/** The theme's colours as the map's root sees them, read again whenever the theme changes. */
export function usePalette(root: RefObject<HTMLElement | null>) {
  const [palette, setPalette] = useState<Palette | null>(null)
  useEffect(() => {
    const read = () => setPalette(readPagePalette(root.current ?? document.documentElement))
    read()
    const watcher = new MutationObserver(read)
    watcher.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class'],
    })
    return () => watcher.disconnect()
  }, [root])
  return palette
}
