import {
  APIError,
  AuthenticationError,
  Forbidden,
  LockedAuth,
  NotFound,
  UnauthorizedError,
  UnverifiedEmail,
  ValidationError,
} from 'payload'
import { describe, expect, it, vi } from 'vitest'

import {
  confirmationRefusal,
  isRefusal,
  orRefusal,
  passwordChangeRefusal,
  resetRefusal,
  signInRefusal,
  signUpRefusal,
} from './failures'

const invalid = () =>
  new ValidationError({ collection: 'users', errors: [{ message: 'Bad', path: 'password' }] })

describe('signInRefusal', () => {
  it('gives one answer for a wrong password, an unknown email, a locked or unverified account', () => {
    for (const error of [
      new AuthenticationError(),
      new LockedAuth(),
      new UnverifiedEmail({}),
      invalid(),
      new APIError('Too many', 429),
    ]) {
      expect(signInRefusal(error)).toBe('refused')
    }
  })

  it('is no answer for a failure on our side', () => {
    expect(signInRefusal(new APIError('Database down', 500))).toBeNull()
    expect(signInRefusal(new Error('Email is required.'))).toBeNull()
    expect(signInRefusal('not an error')).toBeNull()
  })
})

describe('signUpRefusal', () => {
  it('reads Payload’s refusal of a new account as the address taken', () => {
    const taken = new ValidationError({
      errors: [{ message: 'A user with the given email is already registered.', path: 'email' }],
    })
    expect(signUpRefusal(taken)).toBe('address-taken')
  })

  it('is no answer for a failure on our side', () => {
    expect(signUpRefusal(new APIError('Database down', 500))).toBeNull()
    expect(signUpRefusal(new Error('SMTP down'))).toBeNull()
  })
})

describe('isRefusal', () => {
  it('is true for each way Payload refuses a password, whatever the account’s state', () => {
    for (const error of [
      new AuthenticationError(),
      new LockedAuth(),
      new UnverifiedEmail({}),
      invalid(),
    ]) {
      expect(isRefusal(error)).toBe(true)
    }
  })

  it('is false for a failure on our side', () => {
    expect(isRefusal(new APIError('Database down', 500))).toBe(false)
    expect(isRefusal(new Error('boom'))).toBe(false)
    expect(isRefusal('not an error')).toBe(false)
  })
})

describe('passwordChangeRefusal', () => {
  it('asks to sign in again when Payload no longer knows or allows the account', () => {
    expect(passwordChangeRefusal(new UnauthorizedError())).toBe('signed-out')
    expect(passwordChangeRefusal(new Forbidden())).toBe('signed-out')
  })

  it('says the password was refused when Payload rejects the value', () => {
    expect(passwordChangeRefusal(invalid())).toBe('rejected')
  })

  it('is no answer for anything else: a failure on our side', () => {
    expect(passwordChangeRefusal(new APIError('Database down', 500))).toBeNull()
    expect(passwordChangeRefusal(new APIError('Locked', 423))).toBeNull()
    expect(passwordChangeRefusal(new Error('boom'))).toBeNull()
  })
})

describe('resetRefusal', () => {
  it('reads Payload’s refusal of the token as a dead link', () => {
    expect(resetRefusal(new APIError('Token is either invalid or has expired.', 403))).toBe(
      'invalid-link',
    )
  })

  it('says the password was refused when Payload rejects the value', () => {
    expect(resetRefusal(invalid())).toBe('rejected')
  })

  it('is no answer for anything else: a failure on our side', () => {
    expect(resetRefusal(new APIError('Database down', 500))).toBeNull()
    expect(resetRefusal(new APIError('Too many', 429))).toBeNull()
    expect(resetRefusal(new Error('boom'))).toBeNull()
  })
})

describe('confirmationRefusal', () => {
  it('reads any refusal as a dead link: an unknown or used token, an account gone', () => {
    for (const error of [
      new APIError('Verification token is invalid.', 403),
      new NotFound(),
      invalid(),
    ]) {
      expect(confirmationRefusal(error)).toBe('invalid-link')
    }
  })

  it('is no answer for a failure on our side', () => {
    expect(confirmationRefusal(new APIError('Database down', 500))).toBeNull()
    expect(confirmationRefusal(new Error('boom'))).toBeNull()
  })
})

describe('orRefusal', () => {
  const refusal = (error: unknown) => (isRefusal(error) ? 'refused' : null)

  it('answers what the step answers', async () => {
    expect(await orRefusal(async () => 'done', refusal)).toBe('done')
  })

  it('answers Payload’s refusal as the outcome it names', async () => {
    const step = vi.fn().mockRejectedValue(new AuthenticationError())
    expect(await orRefusal(step, refusal)).toBe('refused')
  })

  it('throws any other failure on, the error itself', async () => {
    const down = new APIError('Database down', 500)
    await expect(orRefusal(vi.fn().mockRejectedValue(down), refusal)).rejects.toBe(down)
  })
})
