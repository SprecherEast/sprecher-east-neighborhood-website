'use client'

import React from 'react'
import * as allLocales from 'date-fns/locale'

import { cn } from '@/platform/lib/cn'

import { Disclosure } from './Disclosure'
import { Link } from './Link'

import { currentSectionId, hasOnThisPage, readingLine, type OnThisPageSection } from './onThisPage'

// Test only (#926): a heavy library on every post and event page, to show the JavaScript
// budget failing; reverted in the next commit.
;(globalThis as unknown as { allLocales: unknown }).allLocales = allLocales

export type OnThisPageProps = {
  sections: OnThisPageSection[]
  className?: string
}

/** The id of the section being read: the last heading at or above the reading line */
function useCurrentSection(ids: string[]): string | null {
  const [current, setCurrent] = React.useState<string | null>(null)
  const key = ids.join('\n')

  React.useEffect(() => {
    const ids = key.split('\n')
    let frame = 0
    const update = () => {
      frame = 0
      // Looked up on every update: a live preview can replace a heading's element (h2 to h3)
      // while keeping its id, and a saved element would then be detached
      const elements = ids.flatMap((id) => {
        const element = document.getElementById(id)
        // A heading in a tab that is not open is hidden and reports no place on the page (#1333)
        const closed = element?.closest('[role="tabpanel"][data-state="inactive"]')
        return element && !closed ? [element] : []
      })
      if (elements.length === 0) return
      // The line is where a jump lands (the heading's own scroll margin, set from
      // `--anchor-offset`), so the section a click jumps to is the one highlighted
      const line = readingLine(getComputedStyle(elements[0]).scrollMarginTop)
      const tops = elements.map((element) => ({
        id: element.id,
        top: element.getBoundingClientRect().top,
      }))
      setCurrent(currentSectionId(tops, line))
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [key])

  return current
}

function SectionList({
  sections,
  current,
  onChoose,
}: {
  sections: OnThisPageSection[]
  current: string | null
  onChoose?: () => void
}) {
  return (
    <ol className="space-y-1">
      {sections.map((section) => (
        <li key={section.id}>
          <Link
            href={`#${section.id}`}
            variant="section"
            current={section.id === current ? 'location' : false}
            onClick={onChoose}
            className={cn(section.level === 3 && 'pl-6')}
          >
            {section.text}
          </Link>
        </li>
      ))}
    </ol>
  )
}

/**
 * The article's sections as a menu (#574): the top of the left rail from `lg`, a bar under the site header
 * before that. Jumps are plain `#id` links, so they work without JavaScript; only the highlight of
 * the section being read needs it. Shows nothing for an article with fewer than three sections.
 * Place it where `DetailLayout` takes its `toc`.
 */
export function OnThisPage({ sections, className }: OnThisPageProps) {
  const current = useCurrentSection(sections.map((section) => section.id))
  const detailsRef = React.useRef<HTMLDetailsElement>(null)
  if (!hasOnThisPage(sections)) return null

  const currentText = sections.find((section) => section.id === current)?.text

  return (
    <nav
      aria-label="On this page"
      className={cn(
        // Phones and tablets: a bar that sticks under the site header. From lg: the top of the left
        // rail, which `DetailLayout` makes stick and scroll as one piece with the related content
        'sticky top-[var(--header-height)] z-30 -mx-4 mb-6 border-y border-border bg-background md:-mx-8 noscript:static',
        'lg:static lg:mx-0 lg:mb-0 lg:border-0 lg:bg-transparent lg:p-0',
        className,
      )}
    >
      <Disclosure
        ref={detailsRef}
        variant="bar"
        className="lg:hidden"
        bodyClassName="max-h-[60svh] overflow-y-auto px-2 py-2 md:px-6"
        summary={
          <span className="block truncate">
            On this page
            {currentText && (
              <span className="font-normal text-muted-foreground"> · {currentText}</span>
            )}
          </span>
        }
      >
        <SectionList
          sections={sections}
          current={current}
          onChoose={() => detailsRef.current?.removeAttribute('open')}
        />
      </Disclosure>

      <div className="hidden lg:block">
        <p className="mb-2 px-3 text-xs font-bold tracking-widest text-primary-strong uppercase">
          On this page
        </p>
        <SectionList sections={sections} current={current} />
      </div>
    </nav>
  )
}
