import { Disclosure } from '@/platform/ui/Disclosure'
import { Text } from '@/platform/ui/Text'

/** Where a component is used: how many files, and their names once the reader opens the row. */
export function UsedBy({ name, files }: { name: string; files: string[] }) {
  if (files.length === 0) {
    return (
      <Text variant="small" className="mx-4 my-3">
        Not used yet
      </Text>
    )
  }
  return (
    <Disclosure
      variant="link"
      className="mx-4 mb-1"
      summary={`Used in ${files.length} file${files.length === 1 ? '' : 's'}`}
    >
      {/* A long list scrolls in its own box, which the keyboard can reach, so the panel stays short */}
      <div
        role="group"
        aria-label={`Files that use ${name}`}
        tabIndex={0}
        className="mb-3 max-h-56 overflow-y-auto overscroll-contain rounded-lg bg-surface p-3 focus-visible:outline-2 focus-visible:outline-ring"
      >
        {/* Styled from the list, not on each row: there are hundreds of rows on the page */}
        <ul
          role="list"
          className="space-y-2 text-sm font-medium [overflow-wrap:anywhere] [&_span]:block [&_span]:text-xs [&_span]:font-normal [&_span]:text-muted-foreground"
        >
          {files.map((file) => {
            const cut = file.lastIndexOf('/')
            return (
              <li key={file}>
                {file.slice(cut + 1)}
                <span>{file.slice(0, cut)}</span>
              </li>
            )
          })}
        </ul>
      </div>
    </Disclosure>
  )
}
