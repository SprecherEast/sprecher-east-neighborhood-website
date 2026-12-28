/** How an example is named and where its file is (#1532): one definition for the reader, the index and the tests. */

/**
 * The words of a name in capitals and small letters, joined by `by`: a word starts at a capital after a small letter,
 * and at the last of several capitals (`OnABrandBand` is on, a, brand, band; `CMSLink` is cms, link).
 */
const wordsOf = (name, by) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, `$1${by}$2`)
    .replace(/([A-Z])([A-Z][a-z])/g, `$1${by}$2`)
    .toLowerCase()

/** The words of an export name: `SecondTabOpen` is "Second tab open". */
export function exampleTitle(name) {
  const words = wordsOf(name, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** The link name of an example (the part after the `#`): `SecondTabOpen` is `second-tab-open`. */
export const exampleAnchor = (name) => wordsOf(name, '-').replace(/[^a-z0-9]+/g, '-')

/** The two examples files a component file may have: server examples and, beside them, client ones. */
export function examplesFilesFor(componentFile) {
  const stem = componentFile.replace(/(\.client)?\.tsx$/, '')
  return [
    { file: `${stem}.examples.tsx`, kind: 'server' },
    { file: `${stem}.examples.client.tsx`, kind: 'client' },
  ]
}
