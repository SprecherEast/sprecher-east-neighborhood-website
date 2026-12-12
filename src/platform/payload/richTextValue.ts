import type { RichTextValue } from '@/platform/lib'

/** A rich-text field as Payload stores it: a Lexical document with a root */
type StoredRichText = { root: object }

/**
 * A stored rich-text field as the core's opaque `RichTextValue`, or null when it is empty. The
 * document is carried as it is: only the rich-text renderer reads it (`toEditorState` in
 * `src/platform/richtext/lexicalTree.ts`).
 */
export function toRichTextValue(stored: StoredRichText): RichTextValue
export function toRichTextValue(stored: StoredRichText | null | undefined): RichTextValue | null
export function toRichTextValue(stored: StoredRichText | null | undefined): RichTextValue | null {
  return stored ? (stored as unknown as RichTextValue) : null
}
