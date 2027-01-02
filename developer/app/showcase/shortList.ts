/**
 * The main shared components (epic #1528): every component of the kit is placed once, either under one
 * of the main ones or in the last group, what is not on the list. Being off the list changes nothing: no
 * component merges, moves or goes because of it. `shortList.test.ts` checks it against the showcase index.
 */
export type MainComponent = {
  /** Its standard name, which also finds its sample (`SAMPLES`) */
  name: string
  /** One plain line on what it is for */
  purpose: string
  /** The kit's components it covers, itself included */
  pieces: readonly string[]
}

export type ComponentGroup = { title: string; components: readonly MainComponent[] }

export const MAIN_GROUPS = [
  {
    title: 'Actions and text',
    components: [
      {
        name: 'Button',
        purpose: 'Does something when pressed.',
        pieces: ['Button', 'ButtonRow', 'CopyButton'],
      },
      { name: 'Link', purpose: 'Goes to another page.', pieces: ['Link'] },
      {
        name: 'Text',
        purpose: 'Headings, labels and small facts.',
        pieces: ['Text', 'Caption', 'DateTime', 'MetaList'],
      },
      {
        name: 'Badge',
        purpose: 'A short label, such as a topic.',
        pieces: ['Badge', 'BadgeList', 'CertaintyBadge', 'DateBadge'],
      },
    ],
  },
  {
    title: 'Cards and forms',
    components: [
      {
        name: 'Card',
        purpose: 'A box that holds one item.',
        pieces: [
          'Card',
          'CardMedia',
          'CardBody',
          'CardTitle',
          'CardMeta',
          'CardFooter',
          'CardGrid',
          'CardGridItem',
          'SidebarCTA',
          'RelatedLinks',
          'FactCard',
          'KeyFacts',
        ],
      },
      { name: 'Form', purpose: 'Questions with a send button.', pieces: ['Form'] },
      {
        name: 'Form field',
        purpose: 'One question and its box.',
        pieces: [
          'Field',
          'FieldInput',
          'FieldMoney',
          'FieldTextArea',
          'FieldSelect',
          'FieldCheckbox',
          'SegmentedControl',
          'FieldSwitch',
          'SwitchControl',
        ],
      },
    ],
  },
  {
    title: 'Page layout',
    components: [
      {
        name: 'Page header',
        purpose: 'The title at the top of a page.',
        pieces: ['PageHeader', 'Breadcrumbs', 'PageBackdrop', 'BandBackdrop', 'GlassPanel'],
      },
      { name: 'Section', purpose: 'One band of a page.', pieces: ['Section'] },
      {
        name: 'Two columns',
        purpose: 'A side column beside the text.',
        pieces: ['DetailLayout', 'ArticlePage'],
      },
      {
        name: 'Accordion',
        purpose: 'A row that opens to show more.',
        pieces: ['Disclosure', 'DisclosureSummary'],
      },
    ],
  },
  {
    title: 'Navigation',
    components: [
      {
        name: 'Menu',
        purpose: 'A short list of links.',
        pieces: ['NavMenu', 'PopoverMenu', 'PopoverMenuItem'],
      },
      {
        name: 'Tabs',
        purpose: 'Views that share one spot.',
        pieces: ['Tabs', 'SectionTabs', 'SectionTabsBlock', 'FactTabs', 'FilledText'],
      },
      {
        name: 'Table of contents',
        purpose: 'Jumps to a part of the page.',
        pieces: ['OnThisPage'],
      },
      { name: 'Load more', purpose: 'Shows more of a long list.', pieces: ['LoadMoreFooter'] },
    ],
  },
  {
    title: 'Messages',
    components: [
      {
        name: 'Alert',
        purpose: 'A message inside the page.',
        pieces: ['Alert', 'BannerBlock', 'Dismissible'],
      },
      { name: 'Toast', purpose: 'A short note that pops up.', pieces: ['Toast'] },
      { name: 'Dialog', purpose: 'A window over the page.', pieces: ['Dialog', 'Zoom'] },
      {
        name: 'Empty state',
        purpose: 'What shows when a list is empty.',
        pieces: ['EmptyState', 'PagePlaceholder'],
      },
    ],
  },
  {
    title: 'Pictures, charts and articles',
    components: [
      {
        name: 'Image',
        purpose: 'A photo, a video or a logo.',
        pieces: [
          'Media',
          'ImageMedia',
          'VideoMedia',
          'MediaBlock',
          'Figure',
          'FigureBlock',
          'PanelFigureBlock',
          'FeaturedImage',
          'ImageCredit',
          'Logo',
          'LogoLink',
        ],
      },
      { name: 'Map', purpose: 'A picture that opens a live map.', pieces: ['MapEmbed'] },
      {
        name: 'Chart',
        purpose: 'Numbers as a picture.',
        pieces: [
          'Chart',
          'ChartCaption',
          'ChartDataTable',
          'ChartZoom',
          'Legend',
          'BarChartSvg',
          'BarSegment',
          'BarTrack',
          'BreakdownChart',
          'ScaledBreakdown',
          'SquareGrid',
          'TileGrid',
          'Amount',
          'ShareStrip',
        ],
      },
      {
        name: 'Rich text',
        purpose: 'An article as the editor wrote it.',
        pieces: [
          'RichText',
          'Code',
          'CodeBlock',
          'Steps',
          'Timeline',
          'TimelineList',
          'OutcomeFork',
          'DiagramKey',
        ],
      },
    ],
  },
] as const satisfies readonly ComponentGroup[]

export type MainName = (typeof MAIN_GROUPS)[number]['components'][number]['name']

/**
 * The ones the first page shows, to keep it short; each is on its group's page too. Two that sit side
 * by side on a computer are about as tall as each other, so neither leaves an empty space.
 */
export const FIRST_SHOWN: readonly MainName[] = [
  'Button',
  'Badge',
  'Card',
  'Image',
  'Tabs',
  'Alert',
]

/** What could happen to some components of the kit */
export type Change = {
  pieces: readonly string[]
  /** What they are, in plain words */
  what: string
  /** Where they would go, or why they are not on the list */
  where: string
}

export type ChangeGroup = { title: string; changes: readonly Change[] }

export const NOT_LISTED: readonly ChangeGroup[] = [
  {
    title: 'Merge into a main one',
    changes: [
      { pieces: ['LinkButton'], what: 'Link button', where: 'into Button' },
      { pieces: ['AppLink', 'RouteLink'], what: 'Two inner links', where: 'into Link' },
      { pieces: ['CancelledBadge'], what: 'Cancelled badge', where: 'into Badge' },
      { pieces: ['MetaBar'], what: 'Article facts line', where: 'into Text' },
    ],
  },
  {
    title: 'Move beside the page that uses it',
    changes: [
      {
        pieces: [
          'BillShare',
          'BillAnswer',
          'BillDetails',
          'BillFiguresProvider',
          'BillToastSlot',
          'RatesPanel',
          'PanelHeader',
          'StatusBadgeButton',
          'BreakdownRow',
          'NoteText',
          'RoughEstimator',
          'ShareBill',
          'SliceName',
        ],
        what: 'Tax bill parts',
        where: 'to the tax bill',
      },
      {
        pieces: ['AreaChart', 'HeatMap', 'HeatCell', 'ProgressBar', 'PeriodNav', 'RouteDialog'],
        what: 'Roadmap parts',
        where: 'to the roadmap',
      },
      { pieces: ['BrandLogo', 'TextDivider'], what: 'Sign-in parts', where: 'to sign-in' },
      {
        pieces: ['Switch'],
        what: 'On and off switch',
        where: 'to the system map',
      },
    ],
  },
  {
    title: 'Keep, but off the list',
    changes: [
      {
        pieces: ['JsonLd', 'VersionCheck', 'NavigationProgress', 'LinkPending'],
        what: 'Background helpers',
        where: 'they work by themselves',
      },
    ],
  },
]

/** Every main component, whichever group it is in */
export const MAIN_COMPONENTS = MAIN_GROUPS.flatMap(({ components }) => [...components])

/** The id of a group (its page under `/showcase/` and its link on the first page) or of a component's card */
export const idOf = (title: string): string => title.toLowerCase().replaceAll(/[^a-z]+/g, '-')

/** How many pieces a list of entries holds */
export const countPieces = (entries: readonly { pieces: readonly string[] }[]): number =>
  entries.reduce((total, { pieces }) => total + pieces.length, 0)
