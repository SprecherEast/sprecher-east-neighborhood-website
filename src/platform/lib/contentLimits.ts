/**
 * The longest title a post, event or page may have (#633). A long title wraps badly on a phone and
 * doesn't fit in the breadcrumb trail, and about this many characters is what a search result
 * shows of one. One number, so the CMS field, the agents' suggestions and their tests agree.
 */
export const TITLE_MAX_LENGTH = 60

/**
 * The longest slug a page, post, event or category may have (#838). A slug is one part of an
 * address and may become a redirect's `from`; a title of up to `TITLE_MAX_LENGTH` characters
 * makes a shorter one, so this leaves room for a hand-written one and stops an absurd one.
 */
export const SLUG_MAX_LENGTH = 100
