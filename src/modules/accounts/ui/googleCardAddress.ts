import type { GoogleCardResult } from '../domain/googleLink'
import { SOCIAL_RESULT_PARAM } from '../domain/socialSignIn'
import { ACCOUNT_PATH } from '../paths'

/**
 * The account page with the Google card's report in its address, `?social=…` (#1981): the core
 * answers how a connect or a disconnect ended in the area's words, and the card reads it here.
 */
export const googleCardPath = (result: GoogleCardResult) =>
  `${ACCOUNT_PATH}?${SOCIAL_RESULT_PARAM}=${result}`
