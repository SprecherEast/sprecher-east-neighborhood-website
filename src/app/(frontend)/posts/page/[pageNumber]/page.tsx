import type { Metadata } from 'next/types'

import { notFound } from 'next/navigation'

import { NewsListPage, newsListText, postPageParams } from '@/modules/news/server'
import { parsePageNumber } from '@/platform/lib'

export const revalidate = 600

type Args = { params: Promise<{ pageNumber: string }> }

/**
 * Crawlable, no-JavaScript fallback for the News list. /posts loads more posts as you scroll; its
 * "Load more" control links here when JavaScript is unavailable.
 */
export default async function Page({ params }: Args) {
  const page = parsePageNumber((await params).pageNumber)
  if (page === null) notFound()

  return <NewsListPage shelf="current" page={page} />
}

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  return { title: newsListText('current', Number((await params).pageNumber) || 1).metaTitle }
}

export const generateStaticParams = () => postPageParams('current')
