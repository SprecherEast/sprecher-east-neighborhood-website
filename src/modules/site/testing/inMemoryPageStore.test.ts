import type { AnyBlock } from '../domain/page'
import { doc, paragraph, text } from '../ui/testing/richText'
import { fakePage, inMemoryPageStores, type FakePage } from './inMemoryPageStore'
import { describePageStoreContract, SEEDED_LAYOUT, type SeedPage } from './pageStoreContract'

/**
 * The in-memory fake against the Site pages storage port's contract. A hidden page has no published
 * version; an unpublished edit is its draft.
 */
function toFakePage({ slug, title, hidden, description, heroText, unpublishedEdit }: SeedPage) {
  const page = fakePage<AnyBlock>({
    slug,
    title,
    layout: SEEDED_LAYOUT,
    hero: heroText ? { variant: 'low', body: doc(paragraph(text(heroText))) } : null,
    meta: description ? { title: null, description, image: null } : null,
  })
  const fake: FakePage<AnyBlock> = { published: hidden ? null : page }
  if (hidden) fake.draft = page
  if (unpublishedEdit) fake.draft = { ...page, ...unpublishedEdit }
  return fake
}

describePageStoreContract('the in-memory fake', async () => ({
  seed: async (pages) => inMemoryPageStores(pages.map(toFakePage)),
}))
