import type { Metadata } from 'next'

import { draftMode } from 'next/headers'
import React from 'react'

import { ForumPrompt, getForumUrl } from '@/modules/site/server'
import { documentHref } from '@/platform/lib/documentHref'
import { timelineDatesFrom } from '@/platform/lib/publishedTimeline'
import { articleColumnClass, splitLeadingWideBlocks } from '@/platform/richtext/articleColumn'
import { articleToc } from '@/platform/richtext/articleToc'
import { RichText } from '@/platform/richtext/RichText'
import { richTextBlocks } from '@/platform/richtext/richTextBlocks'
import { ArticlePage } from '@/platform/ui/ArticlePage'
import { LivePreviewListener } from '@/platform/payload/site/LivePreviewListener.client'
import { SidebarCTA } from '@/platform/ui/SidebarCTA'
import { findUpcomingEvents, SidebarEvents } from '@/modules/events/server'
import {
  findRecentPosts,
  getPostBySlug,
  listPostSlugs,
  postByline,
  postHeaderProps,
  postHref,
  postJsonLd,
  SidebarPosts,
} from '@/modules/news/server'
import { generateMeta } from '@/platform/seo/generateMeta'

import { PayloadRedirects } from '../../redirects'

// A scheduled publish or unpublish runs outside a request, where Next can't refresh the cache, so
// the page also re-renders every 10 minutes (#141, decision 0011)
export const revalidate = 600

export async function generateStaticParams() {
  try {
    const posts = await listPostSlugs()
    return posts.map(({ slug }) => ({ slug }))
  } catch (error) {
    console.error('[posts] generateStaticParams failed; falling back to []', error)
    return []
  }
}

type Args = {
  params: Promise<{
    slug?: string
  }>
}

export default async function Post({ params: paramsPromise }: Args) {
  const { isEnabled: draft } = await draftMode()
  const { slug = '' } = await paramsPromise
  // Decode to support slugs with special characters
  const decodedSlug = decodeURIComponent(slug)
  const url = documentHref('posts', decodedSlug)
  const post = await getPostBySlug(decodedSlug)

  if (!post) return <PayloadRedirects url={url} />

  // News, events and the site's forum link meet here, not in either module (decision 0008)
  const [recentPosts, upcomingEvents, forumUrl] = await Promise.all([
    findRecentPosts(post),
    findUpcomingEvents(),
    getForumUrl(),
  ])

  // The day its timelines' dates are read from, as the follow-ups list reads them (#2284)
  const published = timelineDatesFrom(post)
  const textClassName = articleColumnClass(post.content)
  // A picture floats beside text, so an article that opens with a row of cards shows them first and
  // the picture starts beside the text after them (#1023)
  const { lead, rest } = post.heroImage
    ? splitLeadingWideBlocks(post.content)
    : { lead: null, rest: post.content }

  return (
    <ArticlePage
      className="pb-16"
      jsonLd={postJsonLd(post)}
      // Allows redirects for valid pages too
      redirects={<PayloadRedirects disableNotFound url={url} />}
      preview={draft ? <LivePreviewListener /> : null}
      image={post.heroImage}
      lead={
        lead && (
          <RichText
            className={textClassName}
            data={lead}
            anchorSource={post.content}
            published={published}
            blocks={richTextBlocks}
            enableGutter={false}
          />
        )
      }
      header={postHeaderProps(post)}
      byline={postByline(post)}
      bylineAlign="end"
      textClassName={textClassName}
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'News & Updates', href: '/posts' },
        { label: post.title },
      ]}
      toc={articleToc(post.content)}
      aside={
        <>
          <SidebarPosts posts={post.relatedPosts} title="Related Posts" />
          <SidebarPosts posts={recentPosts} title="You May Also Like" />
          <SidebarEvents events={upcomingEvents} title="Upcoming Events" />
          <SidebarCTA
            heading="Get Involved"
            description="Know something we’re missing? Please tell us."
            buttonLabel="Get Involved"
            buttonHref="/get-involved"
          />
        </>
      }
    >
      <RichText
        className={textClassName}
        data={rest ?? post.content}
        anchorSource={post.content}
        published={published}
        blocks={richTextBlocks}
        enableGutter={false}
        besideFloat={Boolean(post.heroImage)}
      />
      <ForumPrompt href={forumUrl} />
    </ArticlePage>
  )
}

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const { slug = '' } = await paramsPromise
  const post = await getPostBySlug(decodeURIComponent(slug))

  const meta = await generateMeta({
    doc: post && { slug: post.slug, title: post.title, meta: post.meta },
  })
  if (!post) return meta

  return {
    ...meta,
    openGraph: {
      ...(meta.openGraph ?? {}),
      url: postHref(post),
    },
  }
}
