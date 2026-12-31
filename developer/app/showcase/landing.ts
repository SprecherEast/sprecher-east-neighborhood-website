import { cn } from '@/platform/ui/cn'
import { HEADER_SCROLL_MARGIN } from '@/platform/ui/scrollMargin'

/** Where a link of the showcase lands: it stands out, and takes focus so the Tab key goes on from it. */
export const LANDING = cn(
  HEADER_SCROLL_MARGIN,
  'target:outline-2 target:outline-ring focus-visible:outline-2 focus-visible:outline-ring',
)
