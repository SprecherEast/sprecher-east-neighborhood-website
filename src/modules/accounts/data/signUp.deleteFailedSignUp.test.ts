import { beforeEach, describe, expect, it, vi } from 'vitest'

import { edges, payloadWithEdges, resetEdges } from '../testing/actionEdges'

vi.mock('payload', async (importActual) => payloadWithEdges(await importActual()))
vi.mock('@payload-config', () => ({ default: {} }))

const { deleteFailedSignUp } = await import('./signUp')

beforeEach(() => {
  resetEdges()
})

const since = new Date('2026-12-18T10:00:00.000Z')

describe('deleteFailedSignUp', () => {
  it('deletes through Payload and answers nothing when it did', async () => {
    edges.delete.mockResolvedValue({ docs: [{ id: 9 }], errors: [] })

    await expect(deleteFailedSignUp('ana@example.com', since)).resolves.toBeUndefined()
  })

  it('throws when Payload answers that it couldn’t delete the account, naming nothing of it', async () => {
    // Payload's delete by `where` reports each account it couldn't delete instead of throwing
    edges.delete.mockResolvedValue({
      docs: [],
      errors: [{ id: 9, isPublic: false, message: 'Database locked for ana@example.com' }],
    })

    const failure = deleteFailedSignUp('ana@example.com', since)

    await expect(failure).rejects.toThrow('Payload could not delete an unfinished sign-up')
    await expect(failure).rejects.not.toThrow(/ana@example\.com/)
  })
})
