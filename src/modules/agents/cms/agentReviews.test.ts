import type { TextField } from 'payload'
import { describe, expect, it } from 'vitest'

import { HELD_REASONS, LINK_HOLD, PUBLISHER_HOLD } from '../domain/autoPublish'
import { HOLD } from '../domain/publishRule'
import { AgentReviews } from './agentReviews'

const reasonsField = AgentReviews.fields.find(
  (field) => 'name' in field && field.name === 'reasons',
) as TextField & { hasMany: true }

describe('the reasons a held review keeps', () => {
  it('lists every reason the publisher can give, once', () => {
    const fixed = [PUBLISHER_HOLD, LINK_HOLD, HOLD].flatMap((reasons) => Object.values(reasons))
    expect([...HELD_REASONS].sort()).toEqual([...new Set(fixed)].sort())
  })

  it('has room for every reason at once, and more added later', () => {
    expect(reasonsField.maxRows).toBeGreaterThanOrEqual(HELD_REASONS.length + 10)
  })

  it('keeps each reason whole', () => {
    for (const reason of HELD_REASONS) {
      expect(reason.length, reason).toBeLessThanOrEqual(reasonsField.maxLength ?? 0)
    }
  })
})
