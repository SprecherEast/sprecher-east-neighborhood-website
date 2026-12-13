import { describe, expect, it } from 'vitest'

import { recordingEmailSender } from './recordingEmailSender'

const email = { to: 'ana@example.com', subject: 'Hello', text: 'Hi', html: '<p>Hi</p>' }

describe('recordingEmailSender', () => {
  it('records each email it is asked to send, in order and unchanged', async () => {
    const sender = recordingEmailSender()
    await sender.send(email)
    await sender.send({ ...email, to: 'ben@example.com' })
    expect(sender.sent).toEqual([email, { ...email, to: 'ben@example.com' }])
  })

  it('fails the next send when told to, records nothing for it, then sends again', async () => {
    const sender = recordingEmailSender()
    sender.failNext(new Error('transport down'))
    await expect(sender.send(email)).rejects.toThrow('transport down')
    expect(sender.sent).toEqual([])
    await sender.send(email)
    expect(sender.sent).toEqual([email])
  })
})
