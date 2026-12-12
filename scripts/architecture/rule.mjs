// The shape of one dependency rule of decision record 0026, section 2.

// Dependency rules (record section 2). `status`: `enforced` = the lint config enforces it today;
// `baselined` = lint enforces it everywhere, and its existing breaks wait in the tracked baseline
// (`eslint-suppressions.json`, record 2.4) that may only shrink; `new` = not yet, or only partly
// (`partly: true`). A baselined or new rule names its `replacement`: the target
// connection a violation turns into (record 3.3, step 5), with the numbers of the 3.1 items it
// belongs to. `kind`: `import` (value and type-only imports), `text` (read from the file's text),
// `data` (read from the data model and collection names).
export const rule = (id, title, status, from, to, kind, extra = {}) => ({
  id,
  title,
  status,
  from,
  to,
  kind,
  replacement: null,
  ...extra,
})

/** The record's mark of a rule: E enforced, B enforced with a baseline, P partly enforced, N new. */
export const markOf = (r) =>
  r.status === 'enforced' ? 'E' : r.status === 'baselined' ? 'B' : r.partly ? 'P' : 'N'
