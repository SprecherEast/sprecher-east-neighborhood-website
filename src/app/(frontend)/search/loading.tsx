import { PagePlaceholder } from '@/platform/ui/PagePlaceholder'

/** The page's shape while it is built, so a tap that opens it shows the page at once (#1966) */
export default function Loading() {
  return <PagePlaceholder layout="list" />
}
