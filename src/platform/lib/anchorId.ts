/** Words as an address part: spaces become hyphens, anything but letters, digits, `_` and `-` goes */
const slug = (text: string): string =>
  text
    .trim()
    .replace(/ /g, '-')
    .replace(/[^\w-]+/g, '')
    .toLowerCase()

/** `Café & the "Big" Plan` → `cafe-the-big-plan`: accents folded to their letters, not dropped */
export const anchorId = (text: string): string =>
  slug(
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' '),
  )
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '') || 'section'
