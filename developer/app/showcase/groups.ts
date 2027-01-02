import { HEADERS } from './samples'
import { idOf, MAIN_GROUPS } from './shortList'

export type ShowcaseGroup = {
  id: string
  title: string
  /** What is in it, for its link on the first page */
  holds: string
  /** The line under the title on its own page */
  description: string
}

const HEADERS_TITLE = 'Headers'
const TRY_IT = 'Change the settings under each one and watch it change.'
const NOT_LISTED_LINE = 'Smaller pieces that could merge or move.'

const namesOf = (entries: readonly { name: string }[]) => entries.map(({ name }) => name).join(', ')

/** The id of the group of headers, which are not main components */
export const HEADERS_ID = idOf(HEADERS_TITLE)

/** Every group that has a page of its own, in the order the first page links to them */
export const GROUPS: readonly ShowcaseGroup[] = [
  ...MAIN_GROUPS.map(({ title, components }) => ({
    title,
    holds: namesOf(components),
    description: TRY_IT,
  })),
  {
    title: HEADERS_TITLE,
    holds: namesOf(HEADERS),
    description: 'Put together from the main components.',
  },
  { title: 'Not on the list', holds: NOT_LISTED_LINE, description: NOT_LISTED_LINE },
].map((group) => ({ id: idOf(group.title), ...group }))

export const groupPath = (id: string): string => `/showcase/${id}/`
