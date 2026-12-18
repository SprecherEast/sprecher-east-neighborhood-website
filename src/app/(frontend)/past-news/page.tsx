import type { Metadata } from 'next/types'

import { NewsListPage, newsListText } from '@/modules/news/server'

export const dynamic = 'force-static'
// A post joins Past news the day after its "Current until" day (#1817)
export const revalidate = 600

/**
 * Past news (#1817): the posts whose "Current until" day has passed, kept for the record. It sits
 * outside `/posts/<slug>`, so no post's address can be this page's.
 */
export default function Page() {
  return <NewsListPage shelf="past" page={1} />
}

export function generateMetadata(): Metadata {
  const { metaTitle, metaDescription } = newsListText('past')
  return { title: metaTitle, description: metaDescription }
}
