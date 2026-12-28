import React from 'react'

import { DetailLayout } from '@/platform/ui/DetailLayout'
import { PAGE_SHELL } from '@/platform/ui/layoutSizes'

import { ShowcaseNav } from '../shell/ShowcaseNav.client'
import { navOf, readShowcase } from '../shell/showcaseIndex'

/** The showcase's pages: the side navigation in the rail from `lg`; before that it is in the header's menu. */
export default function ShowcaseLayout({ children }: { children: React.ReactNode }) {
  return (
    <DetailLayout
      className={PAGE_SHELL}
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
