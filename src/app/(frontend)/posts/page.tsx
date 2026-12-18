import type { Metadata } from 'next/types'

import { NewsListPage, newsListText } from '@/modules/news/server'

export const dynamic = 'force-static'
// Also when a post's "Current until" day ends and it moves to Past news (#1817)
export const revalidate = 600

/** The News list: its first page, rendered on the server; more posts load as the reader scrolls. */
export default function Page() {
  return <NewsListPage shelf="current" page={1} />
}

export function generateMetadata(): Metadata {
  const { metaTitle, metaDescription } = newsListText('current')
  return { title: metaTitle, description: metaDescription }
}
