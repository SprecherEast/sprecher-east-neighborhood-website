import type { PayloadRequest, Where } from 'payload'

import { toConfirmedCutoff, toUnconfirmedCutoff } from '@/platform/lib'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { SubmissionStore } from '../domain/ports'
import type { SubmissionAge } from '../domain/retention'
import { asksForEmail, FORM_SUBMISSIONS, type FormFieldShape } from '../domain/senderEmail'

/*
 * The retention part of Contact forms' storage port on Payload (#274, #1883): the queries the
 * retention task ran before, inside its own request. Submissions are admin-only, and the task runs
 * as nobody, so every query here bypasses access on purpose. It reads only the fields the rules
 * need, never a message's content. No `server-only` guard: `cms.ts` binds these for
 * `payload.config.ts`, which the Payload command line loads outside Next.js.
 */

/**
 * What a message must still be, at the moment it is deleted: not on hold, and either unconfirmed
 * and older than 48 hours, or older than 12 months. The candidate query uses it, and so does the
 * delete itself, so a hold set or a confirmation made in between keeps the message (#274).
 */
const deletableNow = (now: number): Where => ({
  and: [
    { retentionHold: { not_equals: true } },
    {
      or: [
        {
          and: [
            { createdAt: { less_than: toUnconfirmedCutoff(now) } },
            { emailConfirmed: { not_equals: true } },
          ],
        },
        { createdAt: { less_than: toConfirmedCutoff(now) } },
      ],
    },
  ],
})

/** The stored ids these ids name; an id that is no stored id names nothing. */
const toStoredIds = (ids: readonly string[]): number[] =>
  ids.flatMap((id) => {
    const stored = toStoredId(id)
    return stored === null ? [] : [stored]
  })

/** A message's form as the core's id, whether the relation came back as an id or a form. */
const toFormId = (form: number | { id: number } | null | undefined): string | null =>
  form === null || form === undefined ? null : toItemId(typeof form === 'object' ? form.id : form)

/** The distinct addresses of these messages, leaving out those without one. */
const sendersOf = (docs: ReadonlyArray<{ senderEmail?: string | null }>): Set<string> =>
  new Set(docs.flatMap(({ senderEmail }) => (senderEmail ? [senderEmail] : [])))

/** The addresses of the messages that match `where`. */
async function findSenders(req: PayloadRequest, where: Where): Promise<Set<string>> {
  const { docs } = await req.payload.find({
    collection: FORM_SUBMISSIONS,
    where,
    select: { senderEmail: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return sendersOf(docs)
}

/** The retention queries of one request. */
export const retentionStoreFor = (
  req: PayloadRequest,
): Pick<
  SubmissionStore,
  | 'oldEnoughToDelete'
  | 'formsAskingForEmail'
  | 'sendersSince'
  | 'deleteStillExpired'
  | 'sendersWithMessages'
> => ({
  async oldEnoughToDelete(now) {
    const { docs } = await req.payload.find({
      collection: FORM_SUBMISSIONS,
      where: deletableNow(now),
      select: {
        createdAt: true,
        form: true,
        senderEmail: true,
        emailConfirmed: true,
        retentionHold: true,
      },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    return docs.map(
      (doc): SubmissionAge => ({
        id: toItemId(doc.id),
        createdAt: doc.createdAt,
        form: toFormId(doc.form),
        senderEmail: doc.senderEmail ?? null,
        emailConfirmed: doc.emailConfirmed ?? null,
        retentionHold: doc.retentionHold ?? null,
      }),
    )
  },

  /** The forms that ask for an email (a handful: all of them are read). */
  async formsAskingForEmail() {
    const { docs } = await req.payload.find({
      collection: 'forms',
      select: { fields: true },
      pagination: false,
      depth: 0,
      // Forms are public; the task runs as nobody, and reads only which fields each one has
      overrideAccess: true,
      req,
    })
    return new Set(
      docs
        .filter((form) => asksForEmail(form.fields as FormFieldShape[]))
        .map(({ id }) => toItemId(id)),
    )
  },

  sendersSince: (cutoff) =>
    findSenders(req, {
      and: [{ createdAt: { greater_than_equal: cutoff } }, { senderEmail: { exists: true } }],
    }),

  async deleteStillExpired(ids, now) {
    const stored = toStoredIds(ids)
    if (stored.length === 0) return 0
    // One DELETE statement that checks the conditions again, row by row, as it deletes. Payload's
    // `delete` finds first and then deletes each id, which would act on the earlier answer. No
    // hooks or versions are skipped: the collection has neither on delete
    await req.payload.db.deleteMany({
      collection: FORM_SUBMISSIONS,
      where: { and: [{ id: { in: stored } }, deletableNow(now)] },
      req,
    })
    const { totalDocs: left } = await req.payload.count({
      collection: FORM_SUBMISSIONS,
      where: { id: { in: stored } },
      overrideAccess: true,
      req,
    })
    return stored.length - left
  },

  async sendersWithMessages(emails) {
    if (emails.length === 0) return new Set()
    return findSenders(req, { senderEmail: { in: [...emails] } })
  },
})
