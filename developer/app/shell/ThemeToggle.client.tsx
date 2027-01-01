'use client'

import { Moon, Sun } from 'lucide-react'

import { useTheme } from '@/platform/theme/ThemeProvider.client'
import { Switch } from '@/platform/ui'
import { cn } from '@/platform/ui/cn'

/**
 * The light and dark switch between its sun and moon. It starts from the device setting, and a choice is kept on
 * this device for every page (`ThemeProvider`). The exported page can't know the theme, so the switch's place
 * stays empty until the browser does: it never shows the wrong side first.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  return (
    <div className={cn('flex shrink-0 items-center gap-2 text-muted-foreground', className)}>
      <Sun aria-hidden="true" className="size-4" />
      {/* The switch's own size, so nothing moves when it appears */}
      <span className="flex h-6 w-11">
        {theme && (
          <Switch
            label="Dark mode"
            hideLabel
            checked={theme === 'dark'}
            onCheckedChange={(dark) => setTheme(dark ? 'dark' : 'light')}
          />
        )}
      </span>
      <Moon aria-hidden="true" className="size-4" />
    </div>
  )
}
