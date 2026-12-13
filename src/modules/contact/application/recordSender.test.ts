import { describe, expect, it, vi } from 'vitest'

import { inMemorySubmissions } from '../testing/inMemoryContact'
import { recordSender } from './recordSender'

const store = () =>
  inMemorySubmissions({ '1': { fields: [{ blockType: 'email', name: 'email' }] } }, [
    { id: '7', senderEmail: 'ana@example.com', emailConfirmed: false, heldEmails: null },
  ])
const rows = [{ field: 'email', value: ' Ana@Example.com ' }]

describe('recordSender', () => {
  it('finds the sender in the form’s email field', async () => {
    expect(await recordSender(store(), '1', rows)).toBe('ana@example.com')
  })

  it('finds none for a form that is gone, or no form, without asking the store', async () => {
    const submissions = store()
    const formFields = vi.spyOn(submissions, 'formFields')
    expect(await recordSender(submissions, '2', rows)).toBeNull()
    expect(await recordSender(submissions, null, rows)).toBeNull()
    expect(formFields).toHaveBeenCalledOnce()
  })
})
