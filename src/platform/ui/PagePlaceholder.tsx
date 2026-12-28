import React from 'react'

import { cn } from '@/platform/ui/cn'

import { CardGrid } from './CardGrid'
import { PAGE_SHELL } from './layoutSizes'
import { Section } from './Section'

/*
 * What a page built on each visit shows while its content loads (#1966): muted blocks in the page's
 * shape, so the page appears at once and fills in when the content arrives. The blocks pulse gently,
 * and stay still for a reader who asked for less motion. Screen readers hear one "Loading" instead
 * of the blocks. A route's `loading.tsx` places it; the shapes follow the pages they stand for:
 * `form` a narrow form page (log in, sign up, account), `list` a page of cards (search).
 */
const BONE = 'rounded-md bg-muted motion-safe:animate-pulse'

export type PagePlaceholderProps = {
  /** The page's shape: a narrow form, or a header over a grid of cards */
  layout: 'form' | 'list'
}

function Bone({ className }: { className: string }) {
  return <div className={cn(BONE, className)} />
}

const FORM_FIELDS = 3
const LIST_CARDS = 6

function FormShape() {
  return (
    <Section as="div" width="narrow" spacing="center">
      <div className="mb-8 space-y-3">
        <Bone className="h-9 w-2/5" />
        <Bone className="h-5 w-4/5" />
      </div>
      <div className="space-y-6">
        {Array.from({ length: FORM_FIELDS }, (_, field) => (
          <div key={field} className="space-y-2">
            <Bone className="h-4 w-1/4" />
            <Bone className="h-11 w-full" />
          </div>
        ))}
        <Bone className="h-11 w-full" />
      </div>
    </Section>
  )
}

function ListShape() {
  return (
    <div className={PAGE_SHELL}>
      <div className="container mb-12 space-y-4 md:mb-16">
        <Bone className="h-12 w-48" />
        <Bone className="h-11 w-full max-w-xl" />
      </div>
      <div className="container">
        <CardGrid as="div">
          {Array.from({ length: LIST_CARDS }, (_, card) => (
            <div key={card} className="space-y-3">
              <Bone className="aspect-video w-full" />
              <Bone className="h-5 w-4/5" />
              <Bone className="h-4 w-1/2" />
            </div>
          ))}
        </CardGrid>
      </div>
    </div>
  )
}

/** The shape of a page while its content is on its way. */
export function PagePlaceholder({ layout }: PagePlaceholderProps) {
  return (
    <div role="status" data-page-placeholder={layout}>
      <span className="sr-only">Loading</span>
      <div aria-hidden="true">{layout === 'form' ? <FormShape /> : <ListShape />}</div>
    </div>
  )
}
