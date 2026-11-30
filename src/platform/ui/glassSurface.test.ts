import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { MIN_TEXT_CONTRAST } from '@/platform/theme/tokens'
import { contrastRatio, mixOver, readThemeModes } from '@/platform/theme/themeFile'

import { GLASS_CARD_ALPHA, GLASS_SURFACE } from './glassSurface'

const modes = readThemeModes(
  readFileSync(join(process.cwd(), 'src/themes/default/theme.css'), 'utf8'),
)

describe('GLASS_SURFACE', () => {
  it('is the card colour, translucent, over a blurred backdrop, with a hairline border, from theme tokens only', () => {
    for (const part of [
      `bg-card/${GLASS_CARD_ALPHA * 100}`,
      'text-card-foreground',
      'border-border/60',
      'backdrop-blur-xl',
    ])
      expect(GLASS_SURFACE).toContain(part)
    expect(GLASS_SURFACE).not.toMatch(/#[0-9a-f]{3,6}|rgb\(|(?:white|black)\b/i)
  })

  it('turns solid where the browser cannot blur, or the reader asked for less transparency', () => {
    expect(GLASS_SURFACE).toContain('supports-[not(backdrop-filter:blur(1px))]:bg-card')
    expect(GLASS_SURFACE).toContain('[@media(prefers-reduced-transparency:reduce)]:bg-card')
  })

  it.each(['light', 'dark'] as const)(
    'keeps text and quieter text at 4.5:1 over the page or any chart colour behind it in %s mode',
    (mode) => {
      const theme = modes[mode]
      const behinds = [
        theme.background,
        ...Object.keys(theme)
          .filter((k) => /^chart-\d$/.test(k))
          .map((k) => theme[k]),
      ]
      for (const behind of behinds) {
        const glass = mixOver(theme.card, behind, GLASS_CARD_ALPHA)
        for (const text of [theme['card-foreground'], theme['muted-foreground']]) {
          const ratio = contrastRatio(text, glass)
          expect(
            ratio,
            `${text} on ${glass} over ${behind}: ${ratio.toFixed(2)}:1`,
          ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
        }
      }
    },
  )
})
