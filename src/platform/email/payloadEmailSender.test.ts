import { describe, expect, it, vi } from 'vitest'

import { payloadEmailSender } from './payloadEmailSender'

const email = { to: 'ana@example.com', subject: 'Hello', text: 'Hi', html: '<p>Hi</p>' }

describe('payloadEmailSender (#1808)', () => {
  it('passes the email to the configured transport unchanged', async () => {
    const sendEmail = vi.fn().mockResolvedValue(undefined)
    await payloadEmailSender({ payload: { sendEmail } }).send(email)
    expect(sendEmail).toHaveBeenCalledExactlyOnceWith(email)
  })

  it('lets a failed send reach the caller, who decides what to do with it', async () => {
    const sendEmail = vi.fn().mockRejectedValue(new Error('SMTP down'))
    await expect(payloadEmailSender({ payload: { sendEmail } }).send(email)).rejects.toThrow(
      'SMTP down',
    )
  })
})
