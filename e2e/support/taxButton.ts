import { BILL_POST_PATH } from './billRows'

// The Home page's tax button, apart from the page that builds it, so the spec reads no source code

/** The Home page button that opens the "Your share" tab, as the live Home page names it (#1238) */
export const TAX_BUTTON = 'Estimate your tax split'
/** Where it leads: the tax article, on the "Your share" tab */
export const TAX_BUTTON_HREF = `${BILL_POST_PATH}#tab-your-share`
