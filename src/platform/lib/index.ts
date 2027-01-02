// Pure helpers and shared content types, with no framework (docs/architecture/README.md).
// A module's domain may import these and nothing else from platform/.
export { isAddressSegment } from './addressSegment'
export { parseClientIp } from './clientIp'
export { isFromAnotherSite } from './fetchMetadata'
export { resolveBandBackdrop, type BackdropSize, type BandBackdrop } from './bandBackdrop'
export type { BackgroundTasks } from './backgroundTasks'
export type { CategoryEntry, CategoryStore } from './categorized'
export {
  contentKey,
  joinContentChanged,
  throwFailures,
  type ContentChange,
  type ContentChanged,
  type ContentKind,
} from './contentChanged'
export type { ImageRef, ImageVersion, ResolvedLink, RichTextValue } from './content'
export type { ItemId } from './itemId'
export { SLUG_MAX_LENGTH, TITLE_MAX_LENGTH } from './contentLimits'
export { formatDuration } from './formatDuration'
export { NO_STORE_HEADERS } from './noStore'
export { CONFIRMATION_LINK_LIFETIME_MS } from './linkLifetimes'
export { message } from './messages'
export { isSingleAddress, parseEmailAddress } from './emailAddress'
export { escapeMarkup } from './escapeMarkup'
export { toEmailHtml, type OutgoingEmail } from './emailLayout'
export { appendDecision, lastDecision, TAKEN_BACK_UNREVIEWED } from './decisionRecord'
export type { AddressedEmail, EmailSender } from './emailSender'
export type {
  ConfirmedEmailKeeper,
  EmailConfirmedListener,
  EmailConfirmer,
} from './emailConfirmation'
export { cursorAfterLast, parseCursor, type SortCursor, type SortOrder } from './cursor'
export {
  listLimit,
  MAX_PAGE,
  parsePageNumber,
  toPageNumbers,
  type FeedMore,
  type FeedPage,
} from './paging'
export { RETENTION, toConfirmedCutoff, toUnconfirmedCutoff } from './retention'
export { AUDIENCES, type Audience } from './reviewQueue'
export { EVENT_LOCATION_VALUES, toEventLocationType, type EventLocationType } from './eventLocation'
export { isStaffRole, PERMISSIONS, roleMay, type Permission } from './permissions'
export { ACCOUNTS_COLLECTION, ROLES, type Role } from './roles'
export { may, type Viewer } from './viewer'
export { relationId, type Relation } from './relationId'
export { SlidingWindowCounter } from './slidingWindow'
export type { HumanVerifier } from './humanCheck'
export type {
  BodyProblems,
  BodyReading,
  EventChanges,
  EventDraft,
  Filing,
  ItemDraft,
  ListedItem,
  LiveCheck,
  PostChanges,
  PostDraft,
  Provenance,
  PublishedByRun,
  PublishedItem,
  PublishedItems,
  PublishAnswer,
  ReviewDesk,
  ReviewedItem,
  ReviewState,
  SaveAnswer,
  StoreAnswer,
  SuggestedEvent,
  SuggestedItem,
  SuggestionIntake,
  Suggestions,
  VersionedSaveAnswer,
} from './suggestions'
export type { SuggestedPost } from './suggestedPost'
export type { ActionResult } from './actionResult'
export type { CookieFlags, CookieScope, WebCookies, WebRequest } from './webRequest'
