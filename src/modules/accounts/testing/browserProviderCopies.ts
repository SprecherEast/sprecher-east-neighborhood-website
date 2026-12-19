import type { SocialFlow } from '../domain/socialCookies'

/*
 * The one copy each browser holds for a provider, in memory, for the use-case tests (#1898): a
 * started sign-in (`inMemorySignInFlows.ts`) or where its parked answer is
 * (`inMemoryPendingLinks.ts`), never both, as the one signed cookie holds either on Payload. Both
 * fakes of a store share one holder, so the later one replaces the other and taking either uses up
 * whichever it holds (`contract/browserProviderCopy.ts`).
 */

/** What a browser's copy holds, and until when (milliseconds), as the signed cookie says. */
export type BrowserProviderCopy =
  | { holds: 'flow'; flow: SocialFlow; expires: number }
  | { holds: 'parked-answer'; index: number; expires: number }

/** Each browser's copy, by the browser's name. */
export type BrowserProviderCopies = Map<string, BrowserProviderCopy>

/** A holder with no copy in any browser. */
export const browserProviderCopies = (): BrowserProviderCopies => new Map()

/** Takes this browser's copy out of `copies` whatever it holds, and gives it. */
export function takeCopy(copies: BrowserProviderCopies, browser: string) {
  const copy = copies.get(browser)
  copies.delete(browser)
  return copy
}
