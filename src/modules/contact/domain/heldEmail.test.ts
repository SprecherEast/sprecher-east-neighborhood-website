import { describe, expect, it } from 'vitest'

import { withSenderNote } from './heldEmail'

describe('withSenderNote', () => {
  const email = { to: 'team@example.org', from: '', subject: 'Hi', html: '<p>Hello</p>' }

  it('adds the confirmed-sender line to each email, keeping every other header', () => {
    expect(withSenderNote([email], 'ana@example.com')).toEqual([
      { ...email, html: '<p>Hello</p><p>Sender’s email: confirmed.</p>' },
    ])
  })

  it('adds nothing to a message without a sender address', () => {
    expect(withSenderNote([email], null)).toEqual([email])
    expect(withSenderNote([email], '')).toEqual([email])
  })
})
