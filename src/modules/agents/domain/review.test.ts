import { describe, expect, it } from 'vitest'

import { ROUTINE } from './publishRule.fixtures'
import { readReviewInput, readReviewJudgment, REVIEW_STAGES } from './review'
import { REVIEWED } from './review.fixtures'

const INPUT = {
  collection: 'posts',
  id: '7',
  title: 'Holiday trash pickup moves a day',
  version: '41@2026-12-14T19:31:04.000Z',
  judgment: REVIEWED,
}

const stages = (...names: string[]) =>
  names.map((stage) => ({ stage, verdict: 'routine', reason: 'Fine.' }))

describe('a review’s judgment', () => {
  it('is read when it has exactly the four stages, in any order', () => {
    expect(readReviewJudgment(REVIEWED)).toEqual(REVIEWED)
    const reordered = { ...REVIEWED, stages: [...REVIEWED.stages].reverse() }
    expect(readReviewJudgment(reordered)).toEqual(reordered)
  })

  it('keeps a stage that is not routine: the publisher holds on it, the log keeps it', () => {
    const held = {
      ...REVIEWED,
      verdict: 'uncertain',
      stages: [{ stage: 'links', verdict: 'safety', reason: 'A link lands elsewhere.' }].concat(
        REVIEWED.stages.slice(1),
      ),
    }
    expect(readReviewJudgment(held)).toEqual(held)
  })

  it.each([
    ['the filing agent’s own stages', ROUTINE],
    ['a stage missing', { ...REVIEWED, stages: stages('links', 'rules', 'content') }],
    ['a stage twice', { ...REVIEWED, stages: stages('links', 'rules', 'content', 'content') }],
    ['a fifth stage', { ...REVIEWED, stages: stages(...REVIEW_STAGES, 'verify') }],
    ['an unknown stage', { ...REVIEWED, stages: stages('links', 'rules', 'content', 'photo') }],
    ['an extra field', { ...REVIEWED, score: 1 }],
    ['an extra field on a stage', { ...REVIEWED, stages: [{ ...REVIEWED.stages[0], x: 1 }] }],
    ['no verdict', { ...REVIEWED, verdict: undefined }],
    ['an unknown verdict', { ...REVIEWED, verdict: 'fine' }],
    ['a blank reason', { ...REVIEWED, reason: ' ' }],
    ['nothing', undefined],
    ['text', 'routine'],
  ])('is unreadable with %s', (_, value) => {
    expect(readReviewJudgment(value)).toBeNull()
  })
})

describe('a review’s input', () => {
  it('is read with exactly the item, its title, the version and the judgment', () => {
    expect(readReviewInput(INPUT)).toEqual(INPUT)
    expect(readReviewInput({ ...INPUT, collection: 'events' })).toMatchObject({
      collection: 'events',
    })
  })

  it('leaves the judgment to its own reader', () => {
    expect(readReviewInput({ ...INPUT, judgment: 'anything' })).toMatchObject({
      judgment: 'anything',
    })
  })

  it.each([
    ['who reviewed it, which is the server’s to say', { ...INPUT, reviewer: '3' }],
    ['any other extra field', { ...INPUT, status: 'published' }],
    ['another collection', { ...INPUT, collection: 'pages' }],
    ['an id as a number', { ...INPUT, id: 7 }],
    ['a blank title', { ...INPUT, title: '  ' }],
    ['a title over the cap', { ...INPUT, title: 'x'.repeat(61) }],
    ['no version', { ...INPUT, version: undefined }],
    ['a version over the cap', { ...INPUT, version: 'v'.repeat(101) }],
    ['nothing', null],
  ])('is refused with %s', (_, value) => {
    expect(readReviewInput(value)).toBeNull()
  })
})
