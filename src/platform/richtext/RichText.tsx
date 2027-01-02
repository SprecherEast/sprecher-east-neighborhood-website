import type {
  DefaultNodeTypes,
  DefaultTypedEditorState,
  SerializedAutoLinkNode,
  SerializedBlockNode,
  SerializedHeadingNode,
  SerializedLinkNode,
} from '@payloadcms/richtext-lexical'
import type {
  JSXConverter,
  JSXConverterArgs,
  JSXConverters,
  JSXConvertersFunction,
} from '@payloadcms/richtext-lexical/react'
import { RichText as ConvertRichText } from '@payloadcms/richtext-lexical/react'
import React from 'react'

import { cn } from '@/platform/ui/cn'
import type { RichTextValue } from '@/platform/lib'
import { documentHref } from '@/platform/lib/documentHref'
import { Link } from '@/platform/ui/Link'
import { SECTION_SCROLL_MARGIN } from '@/platform/ui/scrollMargin'
import type {
  BannerBlock,
  ChartBlock,
  DiagramKeyBlock,
  FactTabsBlock,
  FigureBlock,
  KeyFactsBlock,
  MediaBlock,
  OutcomeForkBlock,
  SectionTabsBlock,
  StepsBlock,
  TimelineBlock,
} from '@/payload-types'

import type { CodeBlockProps } from './CodeBlock'
import { anchorsByNode } from './headingAnchors'
import { toEditorState } from './lexicalTree'

/** A node for one of the blocks an editor can put inside rich text (`RICH_TEXT_BLOCKS`) */
export type RichTextBlockNode = SerializedBlockNode<
  | BannerBlock
  | CodeBlockProps
  | MediaBlock
  | TimelineBlock
  | StepsBlock
  | KeyFactsBlock
  | OutcomeForkBlock
  | DiagramKeyBlock
  | ChartBlock
  | FactTabsBlock
  | SectionTabsBlock
  | FigureBlock
>

type NodeTypes = DefaultNodeTypes | RichTextBlockNode

/**
 * Renderers for the blocks a rich-text field may hold, by block type. The caller passes them in
 * (post and event pages pass `richTextBlocks`), so this file imports no block, and a block can render
 * rich text of its own without an import cycle (#135).
 */
type BlockConverters = NonNullable<JSXConverters<NodeTypes>['blocks']>

/**
 * What a block renderer is given besides Payload's arguments: the whole article this text belongs
 * to (`RichText`'s `anchorSource`), so a block that holds rich text of its own, such as section
 * tabs (#1333), draws its headings with the ids of the article's menu. Left out when a renderer is
 * called outside `RichText`. `published` is the day the article went up, which a timeline's dates are
 * read from (#2291).
 */
export type BlockExtras = { anchorSource?: RichTextValue; published?: string }

type BlockArgs = JSXConverterArgs<SerializedBlockNode>

type WithExtras<Converter> = Converter extends (args: infer Args) => infer Result
  ? (args: Args & BlockExtras) => Result
  : never

export type RichTextBlocks = {
  [slug in keyof BlockConverters]?: WithExtras<NonNullable<BlockConverters[slug]>>
}

/**
 * Where a rich-text link goes: a site address for a page or post, or the URL the editor typed.
 * Null when there is nowhere to go, such as a link to a document that was deleted (#215).
 */
export function richTextLinkHref(fields: SerializedLinkNode['fields']): string | null {
  if (fields.linkType !== 'internal') return fields.url || null
  // A deleted document leaves the value null; an unpopulated one leaves its ID
  const value = fields.doc?.value
  const slug =
    value && typeof value === 'object' && typeof value.slug === 'string' ? value.slug : ''
  return fields.doc && slug ? documentHref(fields.doc.relationTo, slug) : null
}

// Links are the shared `Link` (inline), with its focus ring and new-tab note; one with nowhere
// to go is plain text rather than a link to the home page
const renderLink = (
  node: SerializedLinkNode | SerializedAutoLinkNode,
  children: React.ReactNode,
): React.ReactNode => {
  const href = richTextLinkHref(node.fields as SerializedLinkNode['fields'])
  if (!href) return children
  return (
    <Link href={href} external={Boolean(node.fields.newTab)}>
      {children}
    </Link>
  )
}

const linkConverters: {
  link: JSXConverter<SerializedLinkNode>
  autolink: JSXConverter<SerializedAutoLinkNode>
} = {
  link: ({ node, nodesToJSX }) => renderLink(node, nodesToJSX({ nodes: node.children })),
  autolink: ({ node, nodesToJSX }) => renderLink(node, nodesToJSX({ nodes: node.children })),
}

const withBlocks =
  (blocks: RichTextBlocks, extras: BlockExtras): JSXConvertersFunction<NodeTypes> =>
  ({ defaultConverters }) => ({
    ...defaultConverters,
    ...linkConverters,
    blocks: Object.fromEntries(
      (
        Object.entries(blocks) as [string, (args: BlockArgs & BlockExtras) => React.ReactNode][]
      ).map(([slug, render]) => [slug, (args: BlockArgs) => render({ ...args, ...extras })]),
    ),
  })

const NO_BLOCKS = withBlocks({}, {})

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])

// An h2 or h3 gets the id `headingAnchors` gives it, and room above it so a jump to it
// (`#whats-next`) lands clear of the sticky site header (#573). Other headings stay as Payload
// draws them.
const withHeadingIds =
  (
    converters: JSXConvertersFunction<NodeTypes>,
    anchors: ReturnType<typeof anchorsByNode>,
  ): JSXConvertersFunction<NodeTypes> =>
  (args) => {
    const base = converters(args)
    const heading: JSXConverter<SerializedHeadingNode> = ({ node, nodesToJSX }) => {
      const anchor = anchors.get(node)
      const Tag = (HEADING_TAGS.has(node.tag) ? node.tag : 'h1') as 'h1' | 'h2' | 'h3' | 'h4'
      return (
        <Tag id={anchor?.id} className={anchor ? SECTION_SCROLL_MARGIN : undefined}>
          {nodesToJSX({ nodes: node.children })}
        </Tag>
      )
    }
    return { ...base, heading }
  }

type Props = {
  /**
   * The document: the core's `RichTextValue`, or a Lexical document as Payload stores it, for a block
   * still typed by Payload (the contact form's messages, decision 0026 §1.5, until #1771). Both are the same
   * document; the renderer is the one place that reads it.
   */
  data: RichTextValue | DefaultTypedEditorState
  /**
   * Renderers for the blocks this field may hold. Pass them for any field whose editor has a
   * blocks feature: Payload draws a block with no renderer as "unknown node". Today post and
   * event content have blocks (`payload.config.test.ts` checks every rich-text field).
   */
  blocks?: RichTextBlocks
  enableGutter?: boolean
  enableProse?: boolean
  /**
   * A picture floats right just before this text (the article's `FeaturedImage`, #1023): the text
   * flows beside it, line by line, instead of forming a box that stays narrow all the way down, and
   * what follows the text clears the picture. A figure inside the text is still kept in it.
   */
  besideFloat?: boolean
  /**
   * The whole article, when `data` is only a part of it (the text after an opening card row): heading
   * ids and the "On this page" menu then come from the whole, so they match. `data`'s nodes must be
   * the same objects as the whole's (`splitLeadingWideBlocks`).
   */
  anchorSource?: RichTextValue
  /**
   * The day the article went up, as an ISO date: a timeline in it reads its dates from that day and
   * keeps its labels up to date (#2291). Without it each label stays as the editor set it.
   */
  published?: string
} & React.HTMLAttributes<HTMLDivElement>

/** Rich text as the editor saved it, with links to pages and posts resolved to site addresses. */
export function RichText(props: Props) {
  const {
    data: document,
    blocks,
    className,
    enableProse = true,
    enableGutter = true,
    besideFloat = false,
    anchorSource,
    published,
    ...rest
  } = props
  // The stored document and the opaque value are the same object (see `data`)
  const data = document as RichTextValue
  return (
    <ConvertRichText
      converters={withHeadingIds(
        blocks ? withBlocks(blocks, { anchorSource: anchorSource ?? data, published }) : NO_BLOCKS,
        anchorsByNode(anchorSource ?? data),
      )}
      className={cn(
        // flow-root keeps a floated figure inside the text, so what follows never wraps around it;
        // beside a float the text is not a box of its own, and a clearing end does the same job
        'payload-richtext',
        besideFloat ? 'block after:clear-both after:block after:content-[""]' : 'flow-root',
        {
          container: enableGutter,
          'mx-auto prose md:prose-md prose-headings:text-balance': enableProse,
          // Without a gutter the parent sets the width: full width, no prose 65ch cap
          // (otherwise `mx-auto` shrinks and centres the text inside flex cards). A max-w-*
          // passed in className still wins, because tailwind-merge drops this max-w-none.
          'w-full max-w-none': !enableGutter,
        },
        className,
      )}
      {...rest}
      data={toEditorState(data)}
    />
  )
}
