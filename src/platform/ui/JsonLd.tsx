import React from 'react'

/**
 * Facts about a page written for search engines, kept safe to print.
 * It is a JSON-LD script tag whose `<` characters are escaped, which prevents XSS when CMS content contains `</script>` or other HTML-like strings.
 */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c')

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
}
