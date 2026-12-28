'use client'

import { Ellipsis } from 'lucide-react'
import React from 'react'

import { Button } from '@/platform/ui/Button'
import { PopoverMenu, PopoverMenuItem } from '@/platform/ui/dialogs/PopoverMenu.client'

import { GalleryEntry, GalleryVariant } from './GalleryEntry'

const STEPS = ['Sample: a group', 'Sample: an area']

/** A button that opens a short list of actions: the header menu's panel, the same one for a longer list, or a rounded glass panel */
export function PopoverMenuGallery() {
  return (
    <GalleryEntry
      name="PopoverMenu"
      description="A button that opens a short list of actions or links when pressed; closes on Escape, a press elsewhere or a pick. The header menu, the system map's folded breadcrumb and the showcase's lists of files use it."
    >
      {(['menu', 'list', 'glass'] as const).map((surface) => (
        <GalleryVariant key={surface} label={surface} className="block min-h-40">
          <PopoverMenu
            label="More steps"
            surface={surface}
            inPlace={surface === 'glass'}
            trigger={
              <Button variant="ghost" size="sm" aria-label="Show 2 more steps">
                <Ellipsis aria-hidden="true" />
              </Button>
            }
          >
            {STEPS.map((step) => (
              <PopoverMenuItem key={step}>
                <Button variant="ghost" size="sm" className="w-full justify-start">
                  {step}
                </Button>
              </PopoverMenuItem>
            ))}
          </PopoverMenu>
        </GalleryVariant>
      ))}
    </GalleryEntry>
  )
}
