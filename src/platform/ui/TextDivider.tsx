import React from 'react'

/**
 * A few words between two groups, with a line on each side.
 * "Or use your email and password" stands so between the quick ways to log in and the form (#1365). The lines are decoration:
 * screen readers read only the words.
 */
export function TextDivider({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-sm text-muted-foreground">
      <span aria-hidden="true" className="h-px flex-1 bg-border" />
      <span>{children}</span>
      <span aria-hidden="true" className="h-px flex-1 bg-border" />
    </div>
  )
}
