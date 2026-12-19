/*
 * The data links News declares (decision 0026 rule D2, #1879): each relation field of another
 * owner's content type that points at a type News owns. Each row names the content type that
 * holds the field (`from`, its slug), the field's path as the data model names it (`field`) and
 * the News type it points at (`to`). What such a link stands for, for the area that holds it, is
 * News's `PostReference` (`domain/types.ts`). The scan reads this list from the file's text
 * (`scripts/knowledge-map/dataLinks.mjs`), so it stays plain string literals, and a row whose
 * `to` News does not own allows nothing; a test checks each row names a real relation field to
 * its type. The rows are Payload's vocabulary, so they sit in `cms/`, not in `domain/`.
 */
export const DATA_LINKS = [
  // A redirect can send an old address to a post
  { from: 'redirects', field: 'to.reference', to: 'posts' },
  // The shared link field (`src/platform/payload/link.ts`) wherever Site pages use it: the header
  // and footer navigation, and a page's hero, content, call to action, section and "top issues"
  { from: 'header', field: 'navItems[].link.reference', to: 'posts' },
  { from: 'header', field: 'navItems[].subItems[].link.reference', to: 'posts' },
  { from: 'footer', field: 'navItems[].link.reference', to: 'posts' },
  { from: 'pages', field: 'hero.links[].link.reference', to: 'posts' },
  { from: 'pages', field: 'layout{content}.columns[].link.reference', to: 'posts' },
  { from: 'pages', field: 'layout{cta}.links[].link.reference', to: 'posts' },
  {
    from: 'pages',
    field: 'layout{section}.items[].content{content}.columns[].link.reference',
    to: 'posts',
  },
  { from: 'pages', field: 'layout{topIssues}.items[].link.reference', to: 'posts' },
  // The archive block's posts an editor picked, which News loads (`application/findArchivePosts.ts`)
  { from: 'pages', field: 'layout{archive}.selectedDocs', to: 'posts' },
] as const
