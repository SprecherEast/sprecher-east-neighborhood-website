/*
 * The data links Contact forms declares (decision 0026 rule D2, §3.2): the relation fields of
 * other owners' content types that may point at Contact forms' types, one row each: the content
 * type holding the field (`from`), its path as the data model names it (`field`) and Contact
 * forms' type (`to`). The map scan reads the list as written text, so it stays plain string
 * literals.
 */
export const DATA_LINKS = [
  // The form block is Contact forms' own block (`cms/formBlock.ts`), stored in Site pages' layout:
  // the form it shows
  { from: 'pages', field: 'layout{formBlock}.form', to: 'forms' },
] as const
