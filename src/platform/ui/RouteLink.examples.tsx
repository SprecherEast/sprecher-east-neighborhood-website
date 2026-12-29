import { defineExample } from './example'
import { linkVariants } from './Link'
import { RouteLink } from './RouteLink.client'
import { Text } from './Text'

export const LinkToANote = defineExample({
  purpose:
    'The link every site link is built on; it has no look, so this one borrows the text link',
  render: () => (
    <div className="flex flex-col items-center gap-3">
      <RouteLink href="#route-link-note" className={linkVariants()}>
        Go to the note below
      </RouteLink>
      <Text variant="small" id="route-link-note">
        This is the note. On a move to another page, this link also tells the progress bar.
      </Text>
    </div>
  ),
})
