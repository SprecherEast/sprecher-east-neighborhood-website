import { cn } from '@/platform/ui/cn'
import { HEADER_SCROLL_MARGIN } from '@/platform/ui/scrollMargin'

/** Where a link of the showcase lands: it stands out, and takes focus so the Tab key goes on from it. */
export const LANDING = cn(
  HEADER_SCROLL_MARGIN,
  'target:ring-2 target:ring-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
)
