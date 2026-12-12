import { cn } from '@/platform/lib/cn'

/**
 * The key that does the same as a control, shown at its end like a keycap. Hidden from screen readers: the help
 * dialog lists every shortcut in words.
 */
export function KeyHint({ keys, className }: { keys: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-border/70 px-1 font-mono text-[0.6875rem] leading-none text-muted-foreground max-md:hidden',
        className,
      )}
    >
      {keys}
    </span>
  )
}
