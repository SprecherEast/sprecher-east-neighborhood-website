import type { RequiredDataFromCollectionSlug } from 'payload'

import { homeStatic } from '../../src/endpoints/seed/home-static'
import { heading, p, root } from '../../src/endpoints/seed/helpers/lexical'
import { TAX_BUTTON, TAX_BUTTON_HREF } from './taxButton'

/**
 * The Home page with its tax-season block (#1844): the starter Home page, then a text block whose
 * button links to a tab of another page, drawn by the same content block, `LinkButton` and
 * `AppLink` as the live one. Text above it puts the button part way down the page, as it is there.
 */
export const homePage: RequiredDataFromCollectionSlug<'pages'> = {
  ...homeStatic,
  layout: [
    {
      blockName: 'Tax season',
      blockType: 'content',
      columns: [
        {
          richText: root([
            heading('h2', 'It’s property tax time'),
            p('The City budget is set, and bills arrive in December. Where does your share go?'),
            p('Some more text, so the button sits part way down the page.'),
          ]),
          size: 'full',
          enableLink: true,
          linkAlign: 'end',
          link: { type: 'custom', appearance: 'default', label: TAX_BUTTON, url: TAX_BUTTON_HREF },
        },
      ],
    },
  ],
}
