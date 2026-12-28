'use client'

import { ChevronDown } from 'lucide-react'

import { Button } from '@/platform/ui/Button'
import { PopoverMenu, PopoverMenuItem } from '@/platform/ui/dialogs/PopoverMenu.client'
import { Text } from '@/platform/ui/Text'

import { REPOSITORY } from '../../../scripts/knowledge-map/vocabulary.mjs'

import { githubUrl } from '../map/links'

/**
 * Where a component is used: how many files, and a press lists them over the page, so no panel changes its height.
 * Each file is a link to its code. In a phone's compact row the count stands alone.
 */
export function UsedBy({ name, files }: { name: string; files: string[] }) {
  if (files.length === 0) {
    return (
      <Text variant="small" as="span" className="in-data-waiting:@max-lg:pr-2">
        Not used directly
      </Text>
    )
  }
  return (
    <PopoverMenu
      surface="list"
      label={`Files that use ${name}`}
      trigger={
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 gap-1 px-2 whitespace-nowrap text-primary-strong lg:px-2"
          iconEnd={<ChevronDown aria-hidden="true" />}
        >
          <span>
            <span className="in-data-waiting:@max-lg:sr-only">Used in</span> {files.length} file
            {files.length === 1 ? '' : 's'}
          </span>
        </Button>
      }
    >
      {files.map((file) => {
        const cut = file.lastIndexOf('/')
        return (
          <PopoverMenuItem key={file}>
            <Button
              variant="ghost"
              size="sm"
              fullWidth
              href={githubUrl(REPOSITORY, file)}
              external
              className="justify-start px-3 py-1.5 text-left font-medium"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {file.slice(cut + 1)}
                <span className="block text-xs font-normal text-muted-foreground">
                  {file.slice(0, cut)}
                </span>
              </span>
            </Button>
          </PopoverMenuItem>
        )
      })}
    </PopoverMenu>
  )
}
