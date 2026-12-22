import { ArrowRight } from 'lucide-react'

import { message } from '@/platform/lib/messages'
import { Link } from '@/platform/ui/Link'

import { newsListHref } from './newsListHref'

/**
 * The link under the News list to Past news (#1817), drawn only when Past news holds a post: a
 * standalone follow-up, so the kit's 44 px action link. It sits centred under the list's
 * end-of-list line, with that footer's own gap, so the two lines that end the list share one axis.
 */
export function PastNewsLink({ shown }: { shown: boolean }) {
  if (!shown) return null

  return (
    <div className="container mt-4 text-center">
      <Link
        href={newsListHref('past')}
        variant="action"
        icon={<ArrowRight aria-hidden="true" />}
        iconPosition="end"
      >
        {message('news.pastNews.link')}
      </Link>
    </div>
  )
}
