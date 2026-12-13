import React from 'react'

import type { RichTextValue } from '@/platform/lib/content'
import { RichText } from '@/platform/richtext/RichText'

/** Text between a form's fields: a full-width grid cell, lined up with the fields (no gutter). */
export const Message: React.FC<{ message: RichTextValue | null }> = ({ message }) => {
  if (!message) return null
  return <RichText data={message} enableGutter={false} />
}
