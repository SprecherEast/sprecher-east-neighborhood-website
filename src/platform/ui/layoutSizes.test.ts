import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  CARD_PICTURE_SIZES,
  CHART_LARGE_WIDTH,
  CHART_SMALL_WIDTH,
  FIGURE_GAP,
  HEADER_BAR,
  HERO_BELOW_GAP,
  HERO_BOTTOM_SPACE,
  HERO_FADE_LENGTH,
  HERO_HORIZON_GAP,
  HERO_PHOTO_HEIGHT,
  HERO_PHOTO_LAYER_BOTTOM,
  HERO_SKY_GAP,
  HERO_SKY_HEIGHT,
  LEGEND_GAP,
  PAGE_MIN_HEIGHT,
  PAGE_SHELL,
  PICTURE_ROW_COLUMNS,
  PICTURE_WIDTH,
  READING_WIDTH,
  SHARED_ROWS_SPACE_4,
  SUBGRID_FOUR_ROWS,
  SUBGRID_THREE_ROWS,
  READING_WIDTH_LG,
  WIDE_QUERY,
} from './layoutSizes'

const globalsCss = readFileSync(join(process.cwd(), 'src/app/(frontend)/globals.css'), 'utf8')

describe('layout sizes', () => {
  it('read one variable each, so a size is defined in one place', () => {
    expect(READING_WIDTH).toBe('max-w-[var(--reading-width)]')
    expect(PAGE_SHELL).toBe('py-24')
    expect(READING_WIDTH_LG).toBe('lg:max-w-[var(--reading-width)]')
    expect(PAGE_MIN_HEIGHT).toBe('min-h-[var(--page-min-height)]')
    expect(HERO_PHOTO_HEIGHT).toBe('h-[var(--hero-photo-h)] min-h-full')
    expect(HERO_SKY_HEIGHT).toBe(
      'min-h-[max(0px,calc(var(--hero-horizon)_-_var(--header-height)))]',
    )
    expect(HERO_SKY_GAP).toBe('pb-[var(--hero-sky-gap)]')
    expect(HERO_HORIZON_GAP).toBe('mt-[var(--hero-horizon-gap)]')
    expect(HERO_BOTTOM_SPACE).toBe('pb-[var(--hero-bottom-space)]')
    expect(HERO_BELOW_GAP).toBe('mb-[var(--hero-below-gap)]')
    expect(HERO_PHOTO_LAYER_BOTTOM).toBe('bottom-[calc(var(--hero-fade-overlap)*-1)]')
    expect(HERO_FADE_LENGTH).toBe('h-[var(--hero-fade-length)]')
    expect(CHART_SMALL_WIDTH).toBe(
      'max-w-[var(--chart-stack-width)] @2xl/chart:max-w-[var(--chart-small-width)]',
    )
    expect(CHART_LARGE_WIDTH).toContain('max-w-[var(--chart-large-width)]')
    expect(FIGURE_GAP).toBe('my-[var(--figure-gap)]')
    expect(LEGEND_GAP).toBe('-mt-[calc(var(--figure-gap)_-_var(--legend-gap))]')
  })

  it("name the theme's `lg` as a media query, so script and stylesheet change layout at one width", () => {
    const lg = /--breakpoint-lg:\s*([\d.]+rem)/.exec(globalsCss)?.[1]
    // 960px, so a phone's "desktop site" mode (about 980px) gets the desktop layout (#545)
    expect(lg).toBe('60rem')
    expect(WIDE_QUERY).toBe(`(min-width: ${lg})`)
  })

  it("size a card's picture by the widths at which `CardGrid` adds columns (#2278)", () => {
    const sm = /--breakpoint-sm:\s*([\d.]+rem)/.exec(globalsCss)?.[1]
    expect(CARD_PICTURE_SIZES).toBe(`${WIDE_QUERY} 33vw, (min-width: ${sm}) 50vw, 100vw`)
  })

  it('keep the look of the header bar (#2152)', () => {
    expect(HEADER_BAR).toBe(
      'sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-md',
    )
  })

  it('give the article picture and the row beside it the same two widths (#1333)', () => {
    expect(PICTURE_WIDTH).toBe('md:w-[var(--picture-width-md)] lg:w-[var(--picture-width-lg)]')
    expect(PICTURE_ROW_COLUMNS).toContain('md:grid-cols-[minmax(0,1fr)_var(--picture-width-md)]')
    expect(PICTURE_ROW_COLUMNS).toContain('lg:grid-cols-[minmax(0,1fr)_var(--picture-width-lg)]')
  })

  it('share their rows by subgrid: one count in both classes, one fewer for the facts (#678)', () => {
    const rows = 4
    expect(SUBGRID_FOUR_ROWS).toContain(`row-span-${rows} `)
    // The foot is the last row, so the facts above it span one fewer
    expect(SUBGRID_THREE_ROWS).toContain(`row-span-${rows - 1} `)
    for (const classes of [SUBGRID_FOUR_ROWS, SUBGRID_THREE_ROWS]) {
      expect(classes).toContain('grid grid-rows-subgrid')
    }
  })

  it('keep the rows of cards that share them apart by a margin the list takes back', () => {
    // The margin equals the gap it replaces: gap-4 for a `CardGrid` gap="sm"
    expect(SHARED_ROWS_SPACE_4).toEqual({ item: 'mb-4', list: '-mb-4 gap-y-0' })
  })

  it('are defined in globals.css, once each', () => {
    for (const name of [
      '--reading-width',
      '--page-min-height',
      '--hero-photo-min',
      '--hero-photo-min-md',
      '--hero-photo-min-lg',
      '--hero-sky-gap',
      '--hero-horizon-gap',
      '--hero-bottom-space',
      '--hero-below-gap',
      '--hero-fade-length',
      '--hero-fade-overlap',
      '--figure-gap',
      '--legend-gap',
      '--picture-width-md',
      '--picture-width-lg',
      '--chart-small-width',
      '--chart-stack-width',
      '--chart-large-width',
    ]) {
      const definitions = globalsCss.match(new RegExp(`^\\s*${name}:`, 'gm')) ?? []
      expect(definitions, name).toHaveLength(1)
    }
  })
})
