import { publishedDecision } from './autoPublish'
import { takenBackLiveDecision } from './liveCheck'
import { misplacedReason, picturesDecision } from './pictures'
import {
  canPublish,
  type ItemState,
  ON_REQUEST_PREFIX,
  takenBackDecision,
} from './publishOnRequest'
import { describeDecision } from './publishRule'
import { revisionPublishedDecision } from './revision'

/**
 * Pictures on a draft the caller's own run filed (#2044): the scout puts approved library pictures
 * on its own suggestion while it waits for review, as the owner's `setPictures` does on his word
 * (#1671). Only a suggestion still waiting, nothing of it live, whose record shows it was never
 * published or taken back. Which run filed it, and whose run that is, the use case checks
 * (`application/pictures/setDraftPictures.ts`); the placing itself is `domain/pictures.ts`.
 */

/** A decision's fixed words: everything before the account and time, or the reasons, it names. */
const fixedStartOf = (decision: string): string => decision.split(/ \(|:/, 1)[0] ?? decision

/**
 * The starts of the decisions that show an item went live at some point: a publish of any kind
 * (on request, by the publish rule, by the site's publisher, a revision going live) and a take-back
 * to the review queue, on request or by the publisher's live check.
 * Each is read from the builder that writes it, so a change of wording can't let one through.
 */
const WAS_LIVE_STARTS = [
  ON_REQUEST_PREFIX,
  describeDecision({ publish: true, reasons: [] }),
  publishedDecision({ id: '0', reviewer: '0' }, new Date(0)),
  revisionPublishedDecision(0, new Date(0)),
  takenBackDecision(0, new Date(0)),
  takenBackLiveDecision({ id: '0' }, [], new Date(0)),
].map(fixedStartOf)

/** Whether any line of an item's decision record shows it was live at some point. */
export const wasEverLive = (record: string | null): boolean =>
  (record ?? '')
    .split('\n')
    .some((line) => WAS_LIVE_STARTS.some((start) => line.trimStart().startsWith(start)))

/**
 * Whether the caller's run may put pictures on this item: a suggestion waiting under exactly this
 * title with nothing of it live (`canPublish`), and never published or taken back. A staff publish
 * in Admin records no line, but it approves the suggestion (`approveOnPublish` in the platform's
 * `reviewQueue.ts`), so it no longer waits; only staff setting it back to `suggested` would hide it.
 */
export const mayPlaceDraftPictures = (item: ItemState | null, title: string): boolean =>
  item !== null && canPublish(item, title) && !wasEverLive(item.publishDecision)

/** The decision recorded on a draft whose filing agent set its pictures. */
export const draftPicturesDecision = (
  agentId: number | string,
  at: Date,
  names: readonly string[],
): string => picturesDecision(agentId, at, names, 'by the AI agent that filed it')

/** One answer for every draft that doesn't qualify, so it never says whether an id exists or whose it is. */
export const NOT_OWN_DRAFT =
  'Nothing was changed: no draft your own run filed with that id and that exact title is waiting in the review queue.'

/**
 * The answer when a picture line of the draft sits where no picture can go. The scout can't change
 * its filed text, so it leaves the pictures to staff and files the line on its own next time.
 */
export const misplacedDraftLine = (name: string): string =>
  `${misplacedReason(name, 'changed')} This draft can't take pictures as it stands: leave them ` +
  "to staff and say so in your run's report. When you file a draft, put each picture line on " +
  'its own line, with a blank line before and after.'

/** The answer to an empty list: the scout places pictures; taking them out is staff's. */
export const NO_PICTURES =
  'Nothing was changed: name at least one picture from the approved library; the first is the cover.'
