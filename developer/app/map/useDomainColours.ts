import { useMemo } from 'react'

import type { Hierarchy } from './domains'
import { spreadColours } from './oklab'
import type { Palette } from './palette'

/** The theme's chart colours the domains' colours are spread from. */
const AREA_BASES = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6'] as const

/** The domains' colours, as distinct as the theme allows (`spreadColours`), from its own chart colours. */
export function useDomainColours(palette: Palette | null, tree: Hierarchy): string[] {
  return useMemo(
    () =>
      palette
        ? spreadColours(
            AREA_BASES.map((t) => palette.tokens[t]),
            tree.domains.length,
            palette.background,
          )
        : [],
    [palette, tree],
  )
}
