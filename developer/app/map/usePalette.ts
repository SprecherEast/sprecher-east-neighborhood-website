import { useEffect, useState } from 'react'

import { readPagePalette, type Palette } from './palette'

/** The theme's colours, read from the page and read again whenever the theme changes. */
export function usePalette() {
  const [palette, setPalette] = useState<Palette | null>(null)
  useEffect(() => {
    const read = () => setPalette(readPagePalette())
    read()
    const watcher = new MutationObserver(read)
    watcher.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class'],
    })
    return () => watcher.disconnect()
  }, [])
  return palette
}
