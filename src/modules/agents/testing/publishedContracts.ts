import { vi } from 'vitest'

import type { PublishedItems } from '@/platform/lib'

/*
 * A fake suggestion contract for the run log's least-privilege tests (#1874): `publishedOf` on its
 * own (`cms/tools/suggestionStores.test.ts`) and where `cms.ts` binds it
 * (`testing/composition.test.ts`). Its published reads answer nothing and are spies; its intake and
 * review desk note each read through `reached`, so a test can prove the run log never touches them.
 */

/** A contract whose published reads are its own, and whose intake and desk note each read. */
export function contractOf(reached: (what: string) => void) {
  const published = {
    fromRuns: vi.fn(async () => []),
    among: vi.fn(async () => []),
    // A read the contract gains later reaches the run log only once `publishedOf` names it
    later: vi.fn(),
  } satisfies PublishedItems & { later: () => void }
  return {
    published,
    get intake() {
      reached('intake')
      return {}
    },
    get desk() {
      reached('desk')
      return {}
    },
  }
}
