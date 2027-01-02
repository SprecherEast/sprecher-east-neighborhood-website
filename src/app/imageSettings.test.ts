import { describe, expect, it } from 'vitest'

import nextConfigForPhase from '../../next.config.js'

const images = nextConfigForPhase('phase-development-server').images ?? {}

describe('the picture copies Next.js makes', () => {
  it('are never wider than a 1920 x 1080 screen', () => {
    expect(Math.max(...(images.deviceSizes ?? []))).toBe(1920)
  })

  it('come in quality 90 for photos in content and 50 for backdrops, and no other', () => {
    expect([...(images.qualities ?? [])].sort()).toEqual([50, 90])
  })
})
