import 'server-only'

import type {
  ArchiveBlock,
  CallToActionBlock,
  ContentBlock,
  EventsThisWeekBlock,
  Footer,
  FormBlock,
  Header,
  MapBlock,
  MediaBlock,
  Page,
  SectionBlock,
  TopIssuesBlock,
} from '@/payload-types'
import { toGoogleMapsEmbedUrl } from '@/platform/lib/googleMapsEmbed'
import { toImageRef } from '@/platform/payload/imageRef'
import { toRichTextValue } from '@/platform/payload/richTextValue'
import { type CmsLink, resolveLink } from '@/platform/payload/resolveLink'

import type {
  ArchiveBlockProps,
  CallToActionBlockProps,
  ContentBlockProps,
  ContentCardGroup,
  ContentColumn,
  ShareBarPercents,
  ContentLayout,
  MapBlockProps,
  SectionBlockProps,
} from '../domain/blocks'
import type { PageHeroProps } from '../domain/hero'
import type { PageDetail, PageLayoutBlock } from '../domain/page'
import type { FooterContent, HeaderNavLink, NavLink } from '../domain/nav'

type StoredColumn = NonNullable<ContentBlock['columns']>[number]
type StoredSize = StoredColumn['size']

/** What news needs to load an archive block's posts: the stored fields, as the editor set them */
export type ArchivePostQuery = Pick<ArchiveBlock, 'populateBy' | 'categories' | 'limit' | 'selectedDocs'>

/** Other areas' blocks, carried as stored: their owners map them where the areas meet (0013) */
type StoredGuestBlock = FormBlock | MediaBlock | EventsThisWeekBlock | TopIssuesBlock

/** One block of a page's layout as the site gets it: its own as plain props, the others as stored */
type SitePageBlock = PageLayoutBlock<StoredGuestBlock, ArchivePostQuery>

/**
 * The layout a content block's columns call for, from their sizes. A stored column with no size
 * counts as not full here, as it always has.
 */
export function toContentLayout(sizes: StoredSize[]): ContentLayout {
  const isMultiColumn = sizes.length > 1 && sizes.some((size) => size !== 'full')
  if (!isMultiColumn) return 'single'
  if (sizes.length === 4 && sizes.every((size) => size !== 'full')) return 'stats'
  // Text beside a side card (two-thirds and one-third); two halves are a pair of cards
  if (sizes.length === 2 && sizes.some((size) => size !== 'half')) return 'columns'
  return 'cards'
}

/** A column holding only headings, and no link: a section title over the cards, not a card */
function isTitleOnly({ enableLink, richText }: StoredColumn): boolean {
  const nodes = richText?.root?.children ?? []
  return !enableLink && nodes.length > 0 && nodes.every((node) => node.type === 'heading')
}

/** The share bar's percents, when all four are set and add up to 100; otherwise none (#1266) */
function toShareBar(stored: StoredColumn['shareBar']): ShareBarPercents | undefined {
  const { schools, city, county, matc } = stored ?? {}
  if (
    typeof schools !== 'number' ||
    typeof city !== 'number' ||
    typeof county !== 'number' ||
    typeof matc !== 'number'
  )
    return undefined
  return Math.round(schools + city + county + matc) === 100
    ? { schools, city, county, matc }
    : undefined
}

function toContentColumn({
  size,
  richText,
  shareBar,
  enableLink,
  link,
  linkAlign,
}: StoredColumn): ContentColumn {
  const resolved = enableLink ? resolveLink(link) : null
  const bar = toShareBar(shareBar)
  return {
    size: size ?? 'full',
    ...(richText && { body: toRichTextValue(richText) }),
    ...(bar && { shareBar: bar }),
    ...(resolved && { link: resolved }),
    ...(resolved && (linkAlign === 'end' || linkAlign === 'beside') && { linkAlign }),
  }
}

/** Cards in groups: each title-only column starts a new group under it */
function toCardGroups(columns: StoredColumn[]): ContentCardGroup[] {
  const groups: ContentCardGroup[] = []
  for (const column of columns) {
    if (isTitleOnly(column)) {
      groups.push({ title: toRichTextValue(column.richText) ?? undefined, cards: [] })
    } else if (groups.length === 0) {
      groups.push({ cards: [toContentColumn(column)] })
    } else {
      groups[groups.length - 1].cards.push(toContentColumn(column))
    }
  }
  return groups
}

export function toContentBlockProps({ columns }: Pick<ContentBlock, 'columns'>): ContentBlockProps {
  const stored = columns ?? []
  const layout = toContentLayout(stored.map(({ size }) => size))
  return layout === 'cards'
    ? { layout, groups: toCardGroups(stored) }
    : { layout, columns: stored.map(toContentColumn) }
}

export function toCallToActionBlockProps({
  richText,
  links,
}: Pick<CallToActionBlock, 'richText' | 'links'>): CallToActionBlockProps {
  return {
    ...(richText && { body: toRichTextValue(richText) }),
    links: (links ?? []).flatMap(({ link }) => resolveLink(link) ?? []),
  }
}

export function toArchiveBlockProps({
  id,
  introContent,
}: Pick<ArchiveBlock, 'id' | 'introContent'>): ArchiveBlockProps {
  return {
    ...(id && { id }),
    ...(introContent && { intro: toRichTextValue(introContent) }),
  }
}

/** The map block as plain props: an address that isn't a Google map embed is dropped (#764) */
export function toMapBlockProps({
  title,
  description,
  embedUrl,
  preview,
}: Pick<MapBlock, 'title' | 'description' | 'embedUrl' | 'preview'>): MapBlockProps {
  const safeEmbedUrl = toGoogleMapsEmbedUrl(embedUrl)
  const image = toImageRef(preview)
  return {
    title,
    description,
    ...(safeEmbedUrl && { embedUrl: safeEmbedUrl }),
    ...(image && { preview: image }),
  }
}

/** The section block as plain props: each item's layout and its blocks, mapped like the page's (#884) */
export function toSectionBlockProps({
  items,
}: Pick<SectionBlock, 'items'>): SectionBlockProps<SitePageBlock> {
  return {
    items: items.map(({ width, align, verticalAlign, phoneOrder, content }) => ({
      width,
      align,
      verticalAlign,
      phoneOrder,
      blocks: toPageLayout(content ?? []),
    })),
  }
}

/** A page's layout with site's own blocks mapped; a block type the site doesn't know is dropped */
export function toPageLayout(layout: Page['layout']): SitePageBlock[] {
  return layout.flatMap((block): SitePageBlock[] => {
    switch (block.blockType) {
      case 'content':
        return [{ blockType: 'content', ...toContentBlockProps(block) }]
      case 'cta':
        return [{ blockType: 'cta', ...toCallToActionBlockProps(block) }]
      case 'archive': {
        const { populateBy, categories, limit, selectedDocs } = block
        const postQuery = { populateBy, categories, limit, selectedDocs }
        return [{ blockType: 'archive', ...toArchiveBlockProps(block), postQuery }]
      }
      case 'mapBlock':
        return [{ blockType: 'mapBlock', ...toMapBlockProps(block) }]
      case 'section':
        return [{ blockType: 'section', ...toSectionBlockProps(block) }]
      case 'formBlock':
      case 'mediaBlock':
      case 'eventsThisWeek':
      case 'topIssues':
        return [block]
      default:
        // Old data may hold a block type that no longer exists: it draws nothing, as before
        block satisfies never
        return []
    }
  })
}

/**
 * The stored page as the site's own `PageDetail`: the hero, the layout and the photos mapped, and
 * no other stored field (ids, dates, draft status) carried on.
 */
export function toPageDetail({
  slug,
  title,
  hero,
  layout,
  backdrop,
  meta,
}: Page): PageDetail<SitePageBlock> {
  return {
    slug,
    title,
    hero: toPageHeroProps(hero),
    layout: toPageLayout(layout),
    backdrop: toImageRef(backdrop),
    meta: meta
      ? {
          title: meta.title ?? null,
          description: meta.description ?? null,
          image: toImageRef(meta.image),
        }
      : null,
  }
}

const HERO_VARIANTS = { highImpact: 'high', mediumImpact: 'medium', lowImpact: 'low' } as const

/**
 * A page's hero as plain props, or `null` when it draws nothing: type `none`, or a hero with no
 * text, image or links. The low hero draws its text only, so it needs text.
 */
export function toPageHeroProps({
  type,
  richText,
  media,
  links,
}: Page['hero']): PageHeroProps | null {
  if (type === 'none') return null
  const body = toRichTextValue(richText) ?? undefined
  const variant = HERO_VARIANTS[type]
  if (variant === 'low') return body ? { variant, body } : null

  const image = toImageRef(media) ?? undefined
  const resolved = (links ?? []).flatMap(({ link }) => resolveLink(link) ?? [])
  if (!body && !image && resolved.length === 0) return null
  return { variant, ...(body && { body }), ...(image && { image }), links: resolved }
}

/** A stored nav link as a plain link, or `null` when it goes nowhere. */
function toNavLink(link: CmsLink | null | undefined): NavLink | null {
  const resolved = resolveLink(link)
  return resolved ? { href: resolved.href, label: resolved.label, external: resolved.external } : null
}

/**
 * The header's nav as plain links (decision 0013): each stored link resolved to an address, with
 * the ones that go nowhere left out. Every other link stays, a Contact page included: the header
 * bar leaves that one out beside its own button (`ui/headerButtons.ts`, #1916).
 */
export function toHeaderNavLinks({ navItems }: Pick<Header, 'navItems'>): HeaderNavLink[] {
  return (navItems ?? []).flatMap(({ link, subItems }) => {
    const resolved = toNavLink(link)
    if (!resolved) return []

    const children = (subItems ?? []).flatMap(({ link: subLink }) => toNavLink(subLink) ?? [])

    // With no usable submenu link the item stays a plain link
    return [children.length > 0 ? { ...resolved, children } : resolved]
  })
}

/**
 * The footer's links, resolved as the header's are, and the forum's address as stored (`null` for
 * none): `toForumUrl` in `domain/forum.ts` decides whether it may be linked.
 */
export function toFooterContent({ navItems, forumUrl }: Pick<Footer, 'navItems' | 'forumUrl'>): FooterContent {
  return {
    links: (navItems ?? []).flatMap(({ link }) => toNavLink(link) ?? []),
    forumAddress: forumUrl || null,
  }
}
