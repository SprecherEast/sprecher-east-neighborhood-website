import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'

import type { RichTextValue } from '@/platform/lib'

import { toEditorState } from './lexicalTree'

/**
 * Rich text as plain text, for places that can't hold HTML such as structured data (JSON-LD).
 * Payload's converter: blocks are separated by a blank line, list items by a line break. Trimmed,
 * so an empty paragraph at the end of an answer doesn't leave a blank line.
 */
export function richTextToPlainText(value: RichTextValue | null | undefined): string {
  return value ? convertLexicalToPlaintext({ data: toEditorState(value) }).trim() : ''
}
