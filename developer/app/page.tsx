import { ArrowRight } from 'lucide-react'

import { Card, CardBody, CardTitle } from '@/platform/ui/Card'
import { CardGrid, CardGridItem } from '@/platform/ui/CardGrid'
import { PAGE_SHELL } from '@/platform/ui/layoutSizes'
import { PageHeader } from '@/platform/ui/PageHeader'
import { Text } from '@/platform/ui/Text'

import { DEVELOPER_PAGES } from './shell/pages'

/**
 * The developer home page (#1531): where the people building the site start, a panel for each developer page.
 * Nothing here is private, so it needs no sign-in.
 */
export default function DeveloperHomePage() {
  return (
    <div className={PAGE_SHELL}>
      <PageHeader
        eyebrow="Developer pages"
        title="For the people building Sprecher East"
        description="This is an unofficial site, made with AI tools. Nothing here is private, and search engines are asked to skip it."
      />
      <div className="container">
        <CardGrid columns={2}>
          {DEVELOPER_PAGES.map(({ href, title, description, icon: Icon }) => (
            <CardGridItem key={href}>
              <Card interactive padding="none">
                <CardBody className="gap-4 md:p-8">
                  <div className="flex items-center justify-between">
                    <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary-strong">
                      <Icon aria-hidden="true" className="size-6" />
                    </span>
                    <ArrowRight
                      aria-hidden="true"
                      className="size-5 text-muted-foreground transition-transform duration-200 group-hover:text-primary-strong motion-safe:group-hover:translate-x-1"
                    />
                  </div>
                  <div className="space-y-2">
                    <CardTitle as="h2" href={href}>
                      {title}
                    </CardTitle>
                    <Text variant="small">{description}</Text>
                  </div>
                </CardBody>
              </Card>
            </CardGridItem>
          ))}
        </CardGrid>
      </div>
    </div>
  )
}
