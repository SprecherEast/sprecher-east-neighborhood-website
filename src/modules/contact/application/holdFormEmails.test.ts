import { describe, expect, it, vi } from 'vitest'

import { inMemorySubmissions } from '../testing/inMemoryContact'
import { holdFormEmails } from './holdFormEmails'

const store = () =>
  inMemorySubmissions({ '1': { fields: [{ blockType: 'email', name: 'email' }] } }, [
    { id: '7', senderEmail: 'ana@example.com', emailConfirmed: false, heldEmails: null },
  ])

describe('holdFormEmails', () => {
  const held = [{ to: 'team@example.org', from: '', subject: 'Website message', html: '<p>Hi</p>' }]

  it('keeps the emails on the message', async () => {
    const submissions = store()
    await holdFormEmails(submissions, '7', held)
    expect(submissions.messages[0]?.heldEmails).toEqual(held)
  })

  it('writes nothing when there are none', async () => {
    const submissions = store()
    const holdEmails = vi.spyOn(submissions, 'holdEmails')
    await holdFormEmails(submissions, '7', [])
    expect(holdEmails).not.toHaveBeenCalled()
  })
})
