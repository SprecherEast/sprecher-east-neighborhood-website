import React from 'react'

import { DetailLayout } from '@/platform/ui/DetailLayout'

import { ShowcaseNav } from '../shell/ShowcaseNav.client'
import { navOf, readShowcase } from '../shell/showcaseIndex'

// A tool page: the spacing baseline's content gap under the header, not the wide band a list page opens with
const SHOWCASE_SHELL = 'pt-6 pb-16 md:pt-8 md:pb-24'

/** The showcase's pages: the side navigation in the rail from `lg`; before that it is in the header's menu. */
export default function ShowcaseLayout({ children }: { children: React.ReactNode }) {
  return (
    <DetailLayout
      className={SHOWCASE_SHELL}
      aside={null}
      toc={
        <div className="max-lg:hidden">
          <ShowcaseNav groups={navOf(readShowcase(process.cwd()))} />
        </div>
      }
    >
      {children}
    </DetailLayout>
  )
}
