import { describe, expect, it } from 'vitest'

import type { Faq, Media, Resource } from '@/payload-types'

import { toFaqEntry, toResourceSummary } from './mappers'

const answer = {
  root: {
    type: 'root',
    children: [],
    direction: null,
    format: '',
    indent: 0,
    version: 1,
  },
} satisfies Faq['answer']

describe('toFaqEntry', () => {
  it('carries the id as opaque text, the question, the answer as rich text and the category', () => {
    const doc = { id: 3, question: 'When is trash day?', answer, category: 'events' as const }
    expect(toFaqEntry(doc)).toEqual({
      id: '3',
      question: 'When is trash day?',
      answer,
      category: 'events',
    })
  })

  it('has no category when none is set (General)', () => {
    expect(toFaqEntry({ id: 3, question: 'Q', answer }).category).toBeNull()
  })
})

describe('toResourceSummary', () => {
  const base = { id: 9, title: 'Mayor', category: 'elected-officials' } as Resource

  it('maps a loaded portrait to our own image', () => {
    const photo = { id: 4, alt: 'Portrait', url: '/api/media/file/mayor.jpg' } as Media
    const summary = toResourceSummary({ ...base, photo, photoCredit: 'City of Madison' })
    expect(summary.photo).toMatchObject({ id: 4, alt: 'Portrait', url: '/api/media/file/mayor.jpg' })
    expect(summary.photoCredit).toBe('City of Madison')
  })

  it('has no portrait when the photo is only an id (not loaded) or empty', () => {
    expect(toResourceSummary({ ...base, photo: 4 }).photo).toBeNull()
    expect(toResourceSummary({ ...base, photo: null }).photo).toBeNull()
  })

  it('keeps the fields the card reads, as stored, with the id as opaque text', () => {
    const links = [{ id: 'a', label: 'Blog', url: 'https://example.com/blog' }]
    const summary = toResourceSummary({
      ...base,
      description: 'The city’s mayor',
      url: 'https://example.com',
      phone: '608-555-0100',
      photoSourceUrl: 'https://example.com/photo',
      links,
    })
    expect(summary).toMatchObject({
      id: '9',
      title: 'Mayor',
      category: 'elected-officials',
      description: 'The city’s mayor',
      url: 'https://example.com',
      phone: '608-555-0100',
      photoSourceUrl: 'https://example.com/photo',
      links,
    })
  })
})
