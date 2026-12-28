/**
 * An examples file's path between `src/platform/` and its ending: `ui/Badge` for `src/platform/ui/Badge.examples.tsx`.
 * The two places that load examples put it back into an `import()` whose fixed parts say which files it may be, so the
 * bundler follows only examples files, and the server's never the client ones. The generated import map
 * (`showcaseRegistry.ts`) names the same files, and a test compares the two; a page can't import it, because it also
 * holds every shared component, and the bundler would send all of them to the browser (75 KB more, compressed, #1533).
 */
export const exampleStem = (file: string) =>
  file.replace(/^src\/platform\//, '').replace(/\.examples(\.client)?\.tsx$/, '')
