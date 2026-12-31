import { numberedNewsListRoute } from '@/modules/news/server'

export const revalidate = 600

// Past news's crawlable no-JavaScript pages (#1817): /past-news loads more as you scroll, and its
// "Load more" control links here when JavaScript is unavailable
const route = numberedNewsListRoute('past')

export default route.Page
export const generateMetadata = route.generateMetadata
export const generateStaticParams = route.generateStaticParams
