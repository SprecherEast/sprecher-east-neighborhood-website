import { describe, expect, it } from 'vitest'

import { NOT_INDEXED } from '@/platform/seo/notIndexed'

import type { PlanIssue } from '../domain/types'
import { toPlanIssueMetadata } from './planIssueMetadata'

describe('toPlanIssueMetadata', () => {
  it('names the tab for the issue and keeps it out of search results', () => {
    const issue = { number: 11, title: 'Add a page' } as PlanIssue
    expect(toPlanIssueMetadata(issue)).toEqual({ title: 'Add a page', robots: NOT_INDEXED })
  })

  it('falls back to the plan title when there is no issue', () => {
    expect(toPlanIssueMetadata(undefined)).toEqual({ title: 'Our plan', robots: NOT_INDEXED })
  })
})
