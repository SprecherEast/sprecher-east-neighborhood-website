import { defineExample } from './example'
import { linkVariants } from './Link'
import { RouteLink } from './RouteLink.client'

export const ToAPage = defineExample({
  purpose: 'The link to another page under every site link; it tells the progress bar',
  render: () => (
    <div className="text-center">
      <RouteLink href="/showcase" className={linkVariants()}>
        Open the showcase
      </RouteLink>
    </div>
  ),
})
