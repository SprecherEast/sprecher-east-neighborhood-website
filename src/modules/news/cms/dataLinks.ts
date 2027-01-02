/*
 * The data links News declares (decision 0026 rule D2, §3.2): the relation fields of other
 * owners' content types that may point at News's types, one row each: the content type holding
 * the field (`from`), its path as the data model names it (`field`) and News's type (`to`).
 * What such a link stands for is News's `PostReference` (`domain/types.ts`). The map scan reads
 * the list as written text, so it stays plain string literals.
 */
export const DATA_LINKS = [
  // A redirect can send an old address to a post
  { from: 'redirects', field: 'to.reference', to: 'posts' },
  // A follow-up names the post that needs another look (#2284)
  { from: 'follow-ups', field: 'item', to: 'posts' },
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
