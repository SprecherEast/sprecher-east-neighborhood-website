import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { Link } from '@/platform/ui'
import { PageHeader } from '@/platform/ui/PageHeader'

import { readShowcase } from '../../shell/showcaseIndex'
import { pagesOf } from '../../shell/showcasePages'
import { ComponentBlock } from '../ComponentBlock'
import { drawAll } from '../drawn'
import { pageExample } from '../pageExample'
import { WaitingList } from '../WaitingList'

type PageProps = { params: Promise<{ slug: string }> }

const pages = () => readShowcase(process.cwd()).flatMap(pagesOf)

// The developer pages are plain files: the ones listed here are all there are
export const dynamicParams = false
export const generateStaticParams = () => pages().map(({ slug }) => ({ slug }))

const pageAt = async ({ params }: PageProps) => {
  const { slug } = await params
  return pages().find((page) => page.slug === slug) ?? notFound()
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  return { title: (await pageAt(props)).title }
}

/**
 * A page of the showcase (#1534): one component with everything it can do, or the smaller components of a group
 * together. `pagesOf` decides which.
 */
export default async function ShowcaseDetailPage(props: PageProps) {
  const { title, own, shown, waiting } = await pageAt(props)
  const examples = shown.flatMap((component) => component.examples)
  const drawings = await drawAll(examples.map((example) => [example.id, pageExample(example)]))
  return (
    <>
      <Link
        href="/showcase/"
        variant="action"
        icon={<ArrowLeft aria-hidden="true" />}
        className="mb-2 lg:hidden"
      >
        All components
      </Link>
      <PageHeader
        variant="compact"
        className={own ? 'mb-2 lg:pt-1' : 'lg:pt-1'}
        title={title}
        description={own?.description}
      />
      <div className="space-y-16">
        {shown.map((component) => (
          <ComponentBlock
            key={component.id}
            component={component}
            drawings={drawings}
            own={own !== null}
          />
        ))}
        {waiting.length > 0 && <WaitingList components={waiting} />}
      </div>
    </>
  )
}
