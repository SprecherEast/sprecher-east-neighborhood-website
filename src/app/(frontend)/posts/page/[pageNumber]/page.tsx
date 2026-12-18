import { numberedNewsListRoute } from '@/modules/news/server'

export const revalidate = 600

// The News list's crawlable no-JavaScript pages: /posts loads more posts as you scroll, and its
// "Load more" control links here when JavaScript is unavailable
const route = numberedNewsListRoute('current')

export default route.Page
export const generateMetadata = route.generateMetadata
export const generateStaticParams = route.generateStaticParams
