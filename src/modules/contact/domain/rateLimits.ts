const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

/**
 * How many public form submissions and emails the site accepts (decision 0004). Protects the
 * inbox, the Mailgun quota and the people whose addresses are typed in from floods. Admins and
 * editors are never limited by the submission limit.
 */
export const RATE_LIMITS = {
  /** The sliding window the connection limit and the site-wide email cap count in. */
  windowMs: HOUR,
  /** Submissions per window from one connection (client IP). */
  submissionsPerConnection: 5,
  /**
   * Form emails sent per window, site-wide. Counted on emails actually going out, not on
   * submission attempts, so junk or failed submissions can't use it up and lock residents out.
   * Bounds Mailgun volume even if X-Forwarded-For is spoofed (#118). Above it, emails are
   * dropped but the submission is still stored in Admin → Form Submissions.
   */
  emailsSiteWide: 30,
  /** Bounded memory: past this many connections, the oldest tracked one is forgotten. */
  trackedConnections: 2000,
  /**
   * Form emails to one address (the confirmation request or the thank-you) per address window,
   * however often the form is sent with it, so a form can't be used to flood someone (#1663). The
   * same count and window as the confirmation link's own per-address limit (#183), and below the
   * five verification emails per user an hour that Amazon Cognito allows. Above it, the email is
   * skipped, the submission is still stored and the visitor sees the same answer.
   */
  emailsPerAddress: 3,
  addressWindowMs: DAY,
  /**
   * Bounded memory: past this many addresses, the one used least recently is forgotten. Well
   * above the form emails the site-wide caps let out in a day, so an address can only be pushed
   * out by many thousands of submissions that each pass the robot check.
   */
  trackedAddresses: 10_000,
} as const
