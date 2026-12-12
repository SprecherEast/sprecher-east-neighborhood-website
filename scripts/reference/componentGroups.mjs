/**
 * How the shared components are grouped into pages under docs/reference/components/ (#718). This is
 * the one thing about the components that code cannot say, so it is written here. The generator
 * fails when an exported component is in no group, or a group names one that no longer exists, so
 * a new component can't be added without choosing its page.
 */
export const COMPONENT_GROUPS = [
  {
    slug: 'actions',
    title: 'Actions',
    intro:
      'Buttons and links. `Button` is the only thing that draws a button; `Link` only ever looks like text; `SegmentedControl` joins a few options into one picker; `BrandLogo` is the mark on a button for a way to sign in.',
    components: [
      'Button',
      'ButtonRow',
      'Link',
      'AppLink',
      'LinkButton',
      'SegmentedControl',
      'BrandLogo',
    ],
  },
  {
    slug: 'form-fields',
    title: 'Form fields',
    intro: 'A `Form` holds `Field`s; a `Field` holds exactly one control.',
    components: [
      'Form',
      'Field',
      'FieldInput',
      'FieldMoney',
      'FieldTextArea',
      'FieldSelect',
      'FieldCheckbox',
    ],
  },
  {
    slug: 'switches',
    title: 'Switches',
    intro:
      'An on or off switch: `Switch` with its label beside it, `Field.Switch` inside a `Field`, and the track and thumb they share.',
    components: ['Switch', 'SwitchControl', 'FieldSwitch'],
  },
  {
    slug: 'cards',
    title: 'Cards',
    intro: 'The one card, its parts, and the grid that lays cards out.',
    components: [
      'Card',
      'CardMedia',
      'CardBody',
      'CardTitle',
      'CardMeta',
      'CardFooter',
      'CardGrid',
      'CardGridItem',
    ],
  },
  {
    slug: 'display',
    title: 'Display',
    intro: 'Text, dates and the other parts that show content.',
    components: [
      'ProgressBar',
      'DateTime',
      'MetaList',
      'MetaBar',
      'Text',
      'TextDivider',
      'Caption',
      'Legend',
      'ImageCredit',
      'FeaturedImage',
    ],
  },
  {
    slug: 'badges',
    title: 'Badges',
    intro:
      'Short labels, some of them buttons (`onPress`): a category, a cancelled event, how sure we are, the day of an event.',
    components: ['Badge', 'BadgeList', 'CancelledBadge', 'CertaintyBadge', 'DateBadge'],
  },
  {
    slug: 'sections',
    title: 'Sections and page headers',
    intro:
      'Larger parts of a page: the page header, empty states, the sidebar call to action, and the expanding rows and tabs.',
    components: [
      'PageHeader',
      'EmptyState',
      'SidebarCTA',
      'Disclosure',
      'DisclosureSummary',
      'Tabs',
    ],
  },
  {
    slug: 'media',
    title: 'Media',
    intro: 'Images and video. `Media` picks the right one for an uploaded file.',
    components: ['Media', 'ImageMedia', 'VideoMedia', 'MapEmbed', 'Figure'],
  },
  {
    slug: 'feedback',
    title: 'Feedback and overlays',
    intro: 'Messages, toasts and dialogs.',
    components: ['Alert', 'Dismissible', 'Toast', 'BillToastSlot', 'Dialog', 'RouteDialog', 'Zoom'],
  },
  {
    slug: 'navigation',
    title: 'Navigation and page tools',
    intro:
      'Breadcrumbs, the table of contents, paging, the popover menu and the helpers that run beside a page.',
    components: [
      'Breadcrumbs',
      'OnThisPage',
      'LoadMoreFooter',
      'PeriodNav',
      'NavMenu',
      'PopoverMenu',
      'PopoverMenuItem',
      'RelatedLinks',
      'AdminBar',
      'LivePreviewListener',
      'VersionCheck',
    ],
  },
  {
    slug: 'layout',
    title: 'Layout and page structure',
    intro: 'The frames a page is built in, and the structured data it carries.',
    components: [
      'Section',
      'PageBackdrop',
      'BandBackdrop',
      'GlassPanel',
      'ArticlePage',
      'DetailLayout',
      'JsonLd',
    ],
  },
  {
    slug: 'charts',
    title: 'Charts',
    intro: 'The chart component and the drawing parts behind its adapters.',
    components: [
      'Chart',
      'ChartDataTable',
      'ChartZoom',
      'SquareGrid',
      'TileGrid',
      'BreakdownChart',
      'Amount',
      'BarChartSvg',
      'BarSegment',
      'ScaledBreakdown',
      'ChartCaption',
      'AreaChart',
    ],
  },
  {
    slug: 'activity-maps',
    title: 'Activity maps',
    intro: 'Days drawn as squares, darker for more, that can be pressed to choose them.',
    components: ['HeatMap', 'HeatCell'],
  },
  {
    slug: 'shares',
    title: 'Shares of a whole',
    intro: 'One whole drawn as a bar, or as a bill with a receipt.',
    components: ['BarTrack', 'ShareBill', 'SliceName', 'ShareStrip'],
  },
  {
    slug: 'rich-text',
    title: 'Rich text',
    intro:
      'The renderer for rich text and the blocks that sit inside it (`src/platform/richtext/`).',
    components: [
      'RichText',
      'BannerBlock',
      'MediaBlock',
      'Code',
      'CodeBlock',
      'CopyButton',
      'Steps',
      'Timeline',
      'OutcomeFork',
      'DiagramKey',
      'FigureBlock',
      'PanelFigureBlock',
      'SectionTabsBlock',
    ],
  },
  {
    slug: 'key-facts',
    title: 'Key facts and fact tabs',
    intro:
      'Key facts as cards, and the fact tabs that open charts, timelines and the whole tax bill (`src/platform/richtext/editorial/`).',
    components: ['KeyFacts', 'FactCard', 'FactTabs', 'SectionTabs', 'FilledText'],
  },
  {
    slug: 'whole-bill',
    title: 'The whole tax bill',
    intro:
      'The parts of the whole-bill block a fact tab opens with: the estimator, the answer card, the rates panel and the rows under the bill (`src/platform/richtext/editorial/`).',
    components: [
      'BillShare',
      'BillAnswer',
      'RatesPanel',
      'PanelHeader',
      'StatusBadgeButton',
      'BillDetails',
      'BreakdownRow',
      'NoteText',
      'RoughEstimator',
      'BillFiguresProvider',
    ],
  },
]
