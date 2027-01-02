'use client'

import { RESOURCE_GROUPS } from '@/modules/directory'
import { CertaintyBadge } from '@/platform/ui/CertaintyBadge'
import { LoadMoreFooter } from '@/platform/ui/LoadMore.client'
import { NavMenu } from '@/platform/ui/NavMenu.client'
import { OnThisPage } from '@/platform/ui/OnThisPage.client'
import { Tabs } from '@/platform/ui/Tabs.client'
import { Text } from '@/platform/ui/Text'

import { MAIN_GROUPS, idOf } from '../shortList'
import { Playground } from './Playground.client'

/** The components on the same page as these samples */
const ON_THIS_PAGE = MAIN_GROUPS.find(({ title }) => title === 'Navigation')?.components ?? []

export function LiveMenu() {
  return (
    <Playground
      name="Menu"
      settings={{
        screen: {
          kind: 'choice',
          label: 'Screen',
          start: 'stacked',
          options: { stacked: 'Phone', dropdown: 'Computer' },
        },
        links: { kind: 'number', label: 'Links', min: 1, max: RESOURCE_GROUPS.length, start: 3 },
      }}
    >
      {({ screen, links }) => (
        <div className={screen === 'stacked' ? 'w-full max-w-xs' : undefined}>
          <NavMenu
            key={screen}
            label="Resources"
            layout={screen}
            items={RESOURCE_GROUPS.slice(0, links).map(({ label }) => ({
              href: `#${idOf('Menu')}`,
              label,
            }))}
          />
        </div>
      )}
    </Playground>
  )
}

const BUDGET_TABS = [
  ['Day-to-day', '$477.7M', 'confirmed'],
  ['Big-project', '$295.9M', 'confirmed'],
  ['Your share', '+$90 a year', 'estimate'],
] as const

export function LiveTabs() {
  return (
    <Playground
      name="Tabs"
      settings={{
        tabs: { kind: 'number', label: 'Tabs', min: 2, max: 3, start: 3 },
        badge: { kind: 'switch', label: 'Badge', start: true },
      }}
    >
      {({ tabs, badge }) => (
        <div className="w-full">
          <Tabs
            key={tabs}
            label="Key facts"
            headingAs="h3"
            defaultValue={BUDGET_TABS[0][0]}
            items={BUDGET_TABS.slice(0, tabs).map(([label, amount, certainty]) => ({
              value: label,
              trigger: label,
              heading: label,
              panel: (
                <div className="flex items-center gap-3">
                  <Text variant="subsection" as="p">
                    {amount}
                  </Text>
                  {badge && <CertaintyBadge certainty={certainty} />}
                </div>
              ),
            }))}
          />
        </div>
      )}
    </Playground>
  )
}

export function LiveContents() {
  return (
    <Playground
      name="Table of contents"
      settings={{
        // Fewer than three headings need no table of contents, so the component draws none
        links: { kind: 'number', label: 'Links', min: 3, max: ON_THIS_PAGE.length, start: 4 },
      }}
    >
      {({ links }) => (
        <OnThisPage
          key={links}
          className="w-full"
          sections={ON_THIS_PAGE.slice(0, links).map(({ name }) => ({
            id: idOf(name),
            text: name,
            level: 2,
          }))}
        />
      )}
    </Playground>
  )
}

const still = () => undefined

export function LiveLoadMore() {
  return (
    <Playground
      name="Load more"
      settings={{
        state: {
          kind: 'choice',
          label: 'State',
          start: 'idle',
          options: { idle: 'Ready', loading: 'Loading', error: 'Problem', done: 'All shown' },
        },
        // The count gives way to the spinner, and nothing is left once all are shown
        shown: {
          kind: 'number',
          label: 'Shown',
          min: 1,
          max: 17,
          start: 12,
          when: { state: ['idle', 'error', 'done'] },
        },
        left: {
          kind: 'number',
          label: 'Left',
          min: 1,
          max: 99,
          start: 5,
          when: { state: ['idle', 'error'] },
        },
      }}
    >
      {({ state, shown, left }) => (
        <LoadMoreFooter
          noun="posts"
          shownCount={shown}
          firstItemNumber={1}
          total={state === 'done' ? shown : shown + left}
          hasMore={state !== 'done'}
          status={state === 'done' ? 'idle' : state}
          autoLoad={false}
          onLoadMore={still}
          fallbackHref={`#${idOf('Load more')}`}
          className="mt-0"
        />
      )}
    </Playground>
  )
}
