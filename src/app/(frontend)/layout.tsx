import type { Metadata } from 'next'

import { cn } from '@/platform/ui/cn'
import React from 'react'

import { AdminBar } from '@/platform/payload/site/AdminBar.client'
import { ThemeDecoration } from '@/platform/theme/ThemeDecoration'
import { JsonLd } from '@/platform/ui/JsonLd'
import { SiteFooter, SiteHeader } from '@/modules/site/server'
import { AccountMenu, AccountProvider } from '@/modules/accounts/server'
import { poppins, poppinsItalic, poppinsLatinExt } from '@/platform/theme/fonts'
import { InitTheme } from '@/platform/theme/InitTheme'
import { Providers } from '@/platform/theme/Providers'
import { mergeOpenGraph } from '@/platform/seo/mergeOpenGraph'
import { organizationJsonLd } from '@/platform/seo/organizationJsonLd'
import { SITE_NAME } from '@/platform/seo/siteName'
import { LikelyHumanClicks } from '@/platform/analytics/LikelyHumanClicks.client'
import { UmamiScript } from '@/platform/analytics/UmamiScript'
import { NavigationProgress } from '@/platform/ui/NavigationProgress.client'
import { VersionCheck } from '@/platform/ui/VersionCheck.client'
import { draftMode } from 'next/headers'

import './globals.css'
import { getServerSideURL } from '@/platform/lib/getURL'
import { Button } from '@/platform/ui'
import { TabLinkScript } from '@/platform/theme/TabLinkScript'

// The page's main content: the skip link jumps to it, and it is marked busy while a page loads
const MAIN_ID = 'main-content'

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { isEnabled } = await draftMode()

  return (
    // data-scroll-behavior: Next keeps page changes instant while in-page jumps glide (#574)
    <html
      className={cn(poppins.variable, poppinsItalic.variable, poppinsLatinExt.variable)}
      data-scroll-behavior="smooth"
      lang="en"
      suppressHydrationWarning
    >
      <head>
        <InitTheme />
        {/* Before the body, so the tab a link names shows from the first frame (#1844) */}
        <TabLinkScript />
        <JsonLd data={organizationJsonLd()} />
      </head>
      <body>
        <Providers>
          <Button
            href={`#${MAIN_ID}`}
            size="sm"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-60 focus:px-4"
          >
            Skip to content
          </Button>
          <AdminBar
            adminBarProps={{
              preview: isEnabled,
            }}
          />

          {/* The header shows who is signed in through the accounts module's menus (0008) */}
          <AccountProvider>
            <SiteHeader
              accountMenu={<AccountMenu variant="bar" />}
              mobileAccountMenu={<AccountMenu variant="drawer" />}
            />
          </AccountProvider>
          <main id={MAIN_ID}>{children}</main>
          <SiteFooter />
          {/* The active theme's decorative layer, if it has one (#409) */}
          <ThemeDecoration />
          {/* The thin bar along the top while the next page loads (#1966) */}
          <NavigationProgress target={MAIN_ID} />
          <VersionCheck />
          {/* Counts visits and likely-human clicks, but never a draft preview (#950, #975); the admin has its own layout */}
          {!isEnabled && (
            <>
              <UmamiScript />
              <LikelyHumanClicks />
            </>
          )}
        </Providers>
      </body>
    </html>
  )
}

export const metadata: Metadata = {
  metadataBase: new URL(getServerSideURL()),
  title: {
    template: `%s — ${SITE_NAME}`,
    default: SITE_NAME,
  },
  description:
    "Connecting neighbors on Madison's Far East Side. Community events, local news, and resources for the Sprecher East neighborhood.",
  openGraph: mergeOpenGraph(),
  twitter: {
    card: 'summary_large_image',
  },
}
