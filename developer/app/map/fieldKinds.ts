import type { StyleToken } from './style'

/** The few kinds of data a field holds, as a reader names them, each with a theme colour for the type bar. */
export const FIELD_KINDS: readonly { key: string; label: string; token: StyleToken }[] = [
  { key: 'text', label: 'Text', token: 'chart-2' },
  { key: 'number', label: 'Number', token: 'chart-1' },
  { key: 'date', label: 'Date', token: 'chart-5' },
  { key: 'yes-no', label: 'Yes / no', token: 'chart-4' },
  { key: 'choice', label: 'Choice', token: 'chart-6' },
  { key: 'link', label: 'Link', token: 'chart-3' },
  { key: 'list', label: 'List or group', token: 'chart-warm-6' },
  { key: 'other', label: 'Other', token: 'primary' },
]

const BY_TYPE: Record<string, string> = {
  text: 'text',
  textarea: 'text',
  email: 'text',
  richText: 'text',
  code: 'text',
  number: 'number',
  date: 'date',
  checkbox: 'yes-no',
  'yes/no': 'yes-no',
  select: 'choice',
  radio: 'choice',
  choice: 'choice',
  relationship: 'link',
  upload: 'link',
  join: 'link',
  array: 'list',
  blocks: 'list',
  group: 'list',
  list: 'list',
  object: 'list',
}

/** The kind of data a field type holds (a Payload field type, or the words the payload reader uses). */
export function fieldKind(type: string): string {
  return BY_TYPE[type] ?? 'other'
}

/** How many fields of each kind, in the order of `FIELD_KINDS`, leaving out the kinds with none. */
export function kindCounts(fields: readonly { kind: string }[]) {
  return FIELD_KINDS.map((k) => ({
    ...k,
    count: fields.filter((f) => f.kind === k.key).length,
  })).filter((k) => k.count > 0)
}
