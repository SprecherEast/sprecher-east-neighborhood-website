import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ItemId, StoreAnswer, SuggestedItem, SuggestionIntake } from '@/platform/lib'

import type * as publishRule from '../../domain/publishRule'
import { decidePublish, describeDecision, HOLD } from '../../domain/publishRule'
import { checkSourceRun } from '../sourceRun'
import { createSuggestion } from './createSuggestion'
import type { SubmitSuggestionInput } from './schemas'

/*
 * How `createSuggestion` files a suggestion through an area's intake (#1872): the publish rule's
 * decision goes in the filing, the store's answer comes back in the tool's words, and a publish
 * attempt that is refused or fails leaves one held draft. The rule's own conditions are pinned in
 * `domain/publishRule.test.ts` and, through the real MCP handler, `publishRule.payload.test.ts`;
 * here the rule's verdict is set by the test.
 */

vi.mock('../../domain/publishRule', async (importOriginal) => ({
  ...(await importOriginal<typeof publishRule>()),
  decidePublish: vi.fn(),
}))
vi.mock('../publishRuleSettings', () => ({
  readPublishRuleSettings: vi.fn(async () => ({ switchOn: true, categories: [] })),
}))
vi.mock('../scopes', () => ({ scopesOfRequest: () => ['read', 'suggest', 'publish'] }))
vi.mock('../sourceRun', () => ({ checkSourceRun: vi.fn(async () => 'none') }))

// The Payload store keeps a refusal's original error beside its answer; here the test does
const causes = new WeakMap<object, unknown>()
vi.mock('@/platform/payload/suggestionStore', () => ({
  refusalCause: (answer: object) => causes.get(answer),
}))

const warn = vi.fn()
const req = { payload: { logger: { warn } } } as unknown as PayloadRequest

const input = {
  collection: 'posts',
  externalId: 'city-news:42',
  contentHash: 'a'.repeat(64),
  runId: 'run-1',
  sourceRunId: null,
} as unknown as SubmitSuggestionInput

const suggestion = { externalId: 'city-news:42' } as SuggestedItem

const PUBLISHED = describeDecision({ publish: true, reasons: [] })
const held = (reason: string) => describeDecision({ publish: false, reasons: [reason] })

/** An intake whose `store` answers each call in turn. */
function intakeAnswering(...answers: Array<StoreAnswer | Error>) {
  const queue = [...answers]
  const intake = {
    readBody: vi.fn(),
    findStored: vi.fn(async (): Promise<ItemId | null> => null),
    store: vi.fn(async (): Promise<StoreAnswer> => {
      const next = queue.shift()
      if (next === undefined) throw new Error('No answer left')
      if (next instanceof Error) throw next
      return next
    }),
    hold: vi.fn(async () => {}),
  } satisfies SuggestionIntake<SuggestedItem>
  return intake
}

const refusedBy = (error: unknown): StoreAnswer => {
  const answer: StoreAnswer = { status: 'refused' }
  causes.set(answer, error)
  return answer
}

const ruleSays = (publish: boolean) =>
  vi
    .mocked(decidePublish)
    .mockReturnValue(
      publish ? { publish: true, reasons: [] } : { publish: false, reasons: [HOLD.notRoutine] },
    )

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(checkSourceRun).mockResolvedValue('none')
})

describe('the filing carries the rule’s decision', () => {
  it('files a publish with the decision, the run and no source run', async () => {
    ruleSays(true)
    const intake = intakeAnswering({ status: 'stored', id: '7', published: true })
    expect(await createSuggestion(req, intake, input, suggestion)).toEqual({
      status: 'created',
      id: '7',
      published: true,
    })
    expect(intake.store).toHaveBeenCalledExactlyOnceWith(suggestion, {
      publish: true,
      decision: PUBLISHED,
      agentRunId: 'run-1',
      sourceRunId: null,
    })
  })

  it('answers what was stored, not what was hoped for', async () => {
    ruleSays(true)
    const intake = intakeAnswering({ status: 'stored', id: '7', published: false })
    expect(await createSuggestion(req, intake, input, suggestion)).toEqual({
      status: 'created',
      id: '7',
      published: false,
    })
  })

  it('records a source run the caller may name', async () => {
    ruleSays(false)
    vi.mocked(checkSourceRun).mockResolvedValue('record')
    const intake = intakeAnswering({ status: 'stored', id: '8', published: false })
    await createSuggestion(req, intake, { ...input, sourceRunId: 'run-0' }, suggestion)
    expect(intake.store).toHaveBeenCalledWith(suggestion, {
      publish: false,
      decision: held(HOLD.notRoutine),
      agentRunId: 'run-1',
      sourceRunId: 'run-0',
    })
  })

  it('holds the item, unasked of the rule, when the source run is not the caller’s to name', async () => {
    ruleSays(true)
    vi.mocked(checkSourceRun).mockResolvedValue('refuse')
    const intake = intakeAnswering({ status: 'stored', id: '9', published: false })
    await createSuggestion(req, intake, { ...input, sourceRunId: 'someone-else' }, suggestion)
    expect(decidePublish).not.toHaveBeenCalled()
    expect(intake.store).toHaveBeenCalledWith(suggestion, {
      publish: false,
      decision: held(HOLD.sourceRun),
      agentRunId: 'run-1',
      sourceRunId: null,
    })
  })
})

describe('a draft the store will not take', () => {
  it('answers duplicate, for the race check, when the store already holds the item', async () => {
    ruleSays(false)
    const intake = intakeAnswering({ status: 'duplicate' })
    expect(await createSuggestion(req, intake, input, suggestion)).toEqual({ status: 'duplicate' })
    expect(intake.store).toHaveBeenCalledOnce()
  })

  it('rethrows the store’s own refusal as it was', async () => {
    ruleSays(false)
    const refusal = new Error('The following field is invalid: title')
    const intake = intakeAnswering(refusedBy(refusal))
    await expect(createSuggestion(req, intake, input, suggestion)).rejects.toBe(refusal)
    expect(intake.store).toHaveBeenCalledOnce()
    expect(intake.hold).not.toHaveBeenCalled()
  })

  it('refuses with a public 400 when the store gives no cause', async () => {
    ruleSays(false)
    const intake = intakeAnswering({ status: 'refused' })
    await expect(createSuggestion(req, intake, input, suggestion)).rejects.toMatchObject({
      name: 'APIError',
      message: 'The suggestion could not be stored.',
      status: 400,
      isPublic: true,
    })
    expect(intake.store).toHaveBeenCalledOnce()
    expect(intake.hold).not.toHaveBeenCalled()
  })

  it('lets any other failure through as it was', async () => {
    ruleSays(false)
    const failure = new Error('database down')
    const intake = intakeAnswering(failure)
    await expect(createSuggestion(req, intake, input, suggestion)).rejects.toBe(failure)
    expect(intake.store).toHaveBeenCalledOnce()
  })
})

describe('a publish attempt that is refused or fails leaves one held draft', () => {
  it('answers duplicate, never a held copy, when the publish meets a stored item', async () => {
    ruleSays(true)
    const intake = intakeAnswering({ status: 'duplicate' })
    expect(await createSuggestion(req, intake, input, suggestion)).toEqual({ status: 'duplicate' })
    expect(intake.store).toHaveBeenCalledOnce()
  })

  it('stores the held draft when the store’s checks refuse the publish', async () => {
    ruleSays(true)
    const intake = intakeAnswering(refusedBy(new Error('Refused on publish.')), {
      status: 'stored',
      id: '11',
      published: false,
    })
    expect(await createSuggestion(req, intake, input, suggestion)).toEqual({
      status: 'created',
      id: '11',
      published: false,
    })
    expect(intake.findStored).toHaveBeenCalledExactlyOnceWith({ externalId: input.externalId })
    expect(intake.store).toHaveBeenLastCalledWith(suggestion, {
      publish: false,
      decision: held(HOLD.checks),
      agentRunId: 'run-1',
      sourceRunId: null,
    })
    // The error's name only: its message can carry the item's own text
    expect(warn).toHaveBeenCalledWith('Publish rule: city-news:42 kept as a draft after Error')
  })

  it('stores the held draft when the publish attempt throws', async () => {
    ruleSays(true)
    const intake = intakeAnswering(new TypeError('a hook broke'), {
      status: 'stored',
      id: '12',
      published: false,
    })
    expect(await createSuggestion(req, intake, input, suggestion)).toEqual({
      status: 'created',
      id: '12',
      published: false,
    })
    expect(intake.store).toHaveBeenLastCalledWith(
      suggestion,
      expect.objectContaining({ publish: false, decision: held(HOLD.failed) }),
    )
    expect(warn).toHaveBeenCalledWith('Publish rule: city-news:42 kept as a draft after TypeError')
  })

  it('sets back the item a failed attempt stored anyway, and never stores it twice', async () => {
    ruleSays(true)
    const intake = intakeAnswering(new Error('a step after saving failed'))
    intake.findStored.mockResolvedValue('13')
    expect(await createSuggestion(req, intake, input, suggestion)).toEqual({
      status: 'created',
      id: '13',
      published: false,
    })
    expect(intake.hold).toHaveBeenCalledExactlyOnceWith('13', held(HOLD.failed))
    expect(intake.store).toHaveBeenCalledOnce()
  })

  it('answers duplicate, for the race check, when the held draft meets another stored item', async () => {
    ruleSays(true)
    const intake = intakeAnswering(new Error('a hook broke'), { status: 'duplicate' })
    expect(await createSuggestion(req, intake, input, suggestion)).toEqual({ status: 'duplicate' })
    expect(intake.hold).not.toHaveBeenCalled()
  })

  it('rethrows the store’s refusal of the held draft as it was', async () => {
    ruleSays(true)
    const refusal = new Error('The following field is invalid: slug')
    const intake = intakeAnswering(new Error('a hook broke'), refusedBy(refusal))
    await expect(createSuggestion(req, intake, input, suggestion)).rejects.toBe(refusal)
  })

  it('lets a failure to set the stored item back reach the caller', async () => {
    ruleSays(true)
    const intake = intakeAnswering(new Error('a hook broke'))
    intake.findStored.mockResolvedValue('14')
    intake.hold.mockRejectedValue(new Error('hold failed'))
    await expect(createSuggestion(req, intake, input, suggestion)).rejects.toThrow('hold failed')
    expect(intake.store).toHaveBeenCalledOnce()
  })
})
