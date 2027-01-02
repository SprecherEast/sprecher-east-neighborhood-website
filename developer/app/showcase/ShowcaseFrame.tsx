import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'

import { Link } from '@/platform/ui/Link'
import { PageHeader } from '@/platform/ui/PageHeader'

import { ThemeToggle } from '../shell/ThemeToggle.client'

/** What every showcase page starts with: the way back, light and dark, and the title */
export function ShowcaseFrame({
  back,
  title,
  description,
  children,
}: {
  back: { href: string; label: string }
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="py-6">
      <div className="container flex items-center justify-between">
        <Link href={back.href} variant="action" icon={<ArrowLeft />}>
          {back.label}
        </Link>
        <ThemeToggle />
      </div>
      <div className="container">
        <PageHeader variant="compact" title={title} description={description} className="mb-4" />
        {children}
      </div>
    </div>
  )
}
