import type { Metadata } from 'next'

import { NOT_INDEXED } from '@/platform/seo/notIndexed'

import type { PlanIssue } from '../domain/types'

/**
 * The tab title and robots rule of a plan issue, for its own page and for the dialog it opens in
 * (#954). A screened or unknown number has no issue and gets the plan's title; the route answers
 * 404 itself.
 */
export function toPlanIssueMetadata(issue: PlanIssue | undefined): Metadata {
  return { title: issue?.title ?? 'Our plan', robots: NOT_INDEXED }
}
