'use client'

import { RotateCcw } from 'lucide-react'
import React, { Fragment, useEffect, useState } from 'react'

import { DISMISSED_BANNERS_KEY } from '@/platform/lib/dismissedBanners'
import { Button } from '@/platform/ui/Button'
import { Disclosure } from '@/platform/ui/Disclosure'
import { defaultSettings } from '@/platform/ui/example'
import { CodeBlock } from '@/platform/richtext/CodeBlock'

import type { ShowcaseExample } from '../shell/showcaseIndex'
import { ChangedExample, type ExampleValues } from './ClientExample.client'
import { ExampleSettings } from './ExampleSettings.client'
import { Boundary } from './WhenNear.client'

/** A banner an example closed is remembered in the browser; forgotten here, so it is there on the next visit. */
function forgetClosedBanners() {
  try {
    localStorage.removeItem(DISMISSED_BANNERS_KEY)
  } catch {
    // Storage is blocked, so nothing was remembered
  }
}

/** Keys that only pass through an example, or leave it. */
const PASSING = new Set(['Tab', 'Shift', 'Escape'])

export type LiveExampleProps = Pick<
  ShowcaseExample,
  'file' | 'name' | 'kind' | 'settings' | 'source'
> & {
  /** What stands in the place of an example that throws */
  problem: React.ReactNode
  /** The example as it starts, drawn by the page */
  children: React.ReactNode
}

/**
 * An example to try (#1534): it takes presses and keys as it does on the site. Its settings are under it, then its code
 * and, once it was used, a button that starts it over.
 */
export function LiveExample({ settings, source, problem, children, ...example }: LiveExampleProps) {
  const [changed, setChanged] = useState<ExampleValues | null>(null)
  const [used, setUsed] = useState(false)
  const [run, setRun] = useState(0)
  const use = () => setUsed(true)

  useEffect(() => {
    window.addEventListener('pagehide', forgetClosedBanners)
    return () => {
      window.removeEventListener('pagehide', forgetClosedBanners)
      forgetClosedBanners()
    }
  }, [])

  const startOver = (event: React.MouseEvent<HTMLElement>) => {
    // The button goes away, so focus goes to the example's card instead of nowhere
    event.currentTarget.closest('article')?.focus({ preventScroll: true })
    forgetClosedBanners()
    setChanged(null)
    setUsed(false)
    setRun(run + 1)
  }

  return (
    <>
      {/* One wider than its box scrolls inside it, and the page never does */}
      <div
        data-example
        className="overflow-x-auto border-y border-border bg-background p-4"
        onClickCapture={use}
        onKeyDownCapture={({ key }) => {
          if (!PASSING.has(key)) use()
        }}
      >
        <Fragment key={run}>
          <Boundary fallback={problem}>
            {changed ? <ChangedExample {...example} values={changed} start={children} /> : children}
          </Boundary>
        </Fragment>
      </div>
      <div className="@container px-4 py-2">
        {Object.keys(settings).length > 0 && (
          <div className="pt-2 pb-2">
            <ExampleSettings
              settings={settings}
              values={changed ?? defaultSettings(settings)}
              onChange={(name, value) => {
                setChanged({ ...(changed ?? defaultSettings(settings)), [name]: value })
                use()
              }}
            />
          </div>
        )}
        <div className="relative">
          <Disclosure variant="link" summary="Code">
            <CodeBlock blockType="code" language="tsx" code={source} />
          </Disclosure>
          {used && (
            <Button
              variant="ghost"
              size="sm"
              className="absolute top-0 -right-3"
              iconStart={<RotateCcw aria-hidden="true" />}
              onClick={startOver}
            >
              Start over
            </Button>
          )}
        </div>
      </div>
    </>
  )
}
