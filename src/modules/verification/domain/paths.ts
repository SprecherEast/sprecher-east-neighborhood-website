/** The page a confirmation link opens, with `?token=…`. */
export const CONFIRM_EMAIL_PATH = '/confirm-email'

/**
 * The address the page's Confirm button posts the token to: a plain address, so the browser client
 * and the endpoint agree on it without domain/ naming the collection. The collection
 * (`cms/emailConfirmations.ts`) and its endpoint (`cms/confirmEndpoint.ts`) serve it, and their test
 * fails if the three stop agreeing (#1900).
 */
export const CONFIRM_API_PATH = '/api/email-confirmations/confirm'

/** The `error` the endpoint answers (400) when the robot check fails, so the page can say so. */
export const ROBOT_CHECK_ERROR = 'robot-check'
