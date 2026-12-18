import type { Metadata } from 'next/types'

import { notFound } from 'next/navigation'

import { NewsListPage, newsListText, postPageParams } from '@/modules/news/server'
import { parsePageNumber } from '@/platform/lib'

export const revalidate = 600

export const generateStaticParams = () => postPageParams('past')

type Args = { params: Promise<{ pageNumber: string }> }

/**
 * Crawlable, no-JavaScript fallback for Past news (#1817). /past-news loads more as you scroll; its
 * "Load more" control links here when JavaScript is unavailable. A page past the end is not found.
 */
export default async function Page({ params }: Args) {
  const page = parsePageNumber((await params).pageNumber)
  if (page === null) notFound()

  return <NewsListPage shelf="past" page={page} />
}

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  return { title: newsListText('past', Number((await params).pageNumber) || 1).metaTitle }
}
