/** The kit's components that are not on the short list (`shortList.ts`), and what could happen to each. */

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
