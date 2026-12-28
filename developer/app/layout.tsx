import type { Metadata } from 'next'
import React from 'react'

import { Button } from '@/platform/ui'
import { cn } from '@/platform/ui/cn'
import { NavigationProgress } from '@/platform/ui/NavigationProgress.client'
import { MAIN_ID, SKIP_LINK } from '@/platform/ui/page-behaviors/skipLink'
import { NOT_INDEXED } from '@/platform/seo/notIndexed'
import { poppins, poppinsLatinExt } from '@/platform/theme/fonts'
import { THEME_SCRIPT } from '@/platform/theme/InitTheme'
import { Providers } from '@/platform/theme/Providers'

import { DeveloperHeader } from './shell/DeveloperHeader.client'
import { navOf, readShowcase } from './shell/showcaseIndex'

// The site's stylesheet (./globals.css imports it): the theme tokens, the breakpoints and the kit's layout sizes, so the
// developer pages are styled by the same rules as the site, light and dark
import './globals.css'

/** The host also sends `X-Robots-Tag: noindex` (ops/caddy/developer-site.caddy); this is the page's own. */
export const metadata: Metadata = {
  title: {
    default: 'Sprecher East developer pages',
    template: '%s | Sprecher East developer pages',
  },
  robots: NOT_INDEXED,
}

/** The shell around every developer page (#1531): the theme set before the first paint, the skip link and the header. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      className={cn(poppins.variable, poppinsLatinExt.variable)}
      data-scroll-behavior="smooth"
      lang="en"
      suppressHydrationWarning
    >
      <head>
        {/* A plain script, not `InitTheme`: it runs before the body is read, so no wrong theme shows first */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Providers>
          <Button href={`#${MAIN_ID}`} size="sm" className={SKIP_LINK}>
            Skip to content
          </Button>
          <DeveloperHeader
            groups={navOf(readShowcase(process.cwd()))}
            basePath={process.env.DEVELOPER_BASE_PATH ?? ''}
          />
          <main id={MAIN_ID}>{children}</main>
          <NavigationProgress target={MAIN_ID} />
        </Providers>
      </body>
    </html>
  )
}
