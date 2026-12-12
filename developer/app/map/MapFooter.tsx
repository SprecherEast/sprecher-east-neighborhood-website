/** The strip along the bottom: when the map was built, and the command that builds it again (kept on a phone too). */
export function MapFooter({
  builtAt,
  rebuildCommand,
}: {
  builtAt: string
  rebuildCommand: string
}) {
  return (
    <footer className="absolute inset-x-0 bottom-0 z-20 flex min-h-8 flex-wrap items-center justify-between gap-x-3 border-t border-border/50 bg-card/60 px-3 py-1 text-xs text-muted-foreground backdrop-blur-xl">
      <span className="min-w-0">
        Built {builtAt}
        <span className="max-sm:hidden"> from the repository’s notes and code</span>
      </span>
      <span className="shrink-0">
        <span className="hidden sm:inline">Rebuild: </span>
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
          {rebuildCommand}
        </code>
      </span>
    </footer>
  )
}
