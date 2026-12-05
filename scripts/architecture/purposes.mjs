// What each outside package is for (#1733; described in docs/project/tooling.md, System map data). The
// package families (vocabulary.mjs) sort imports by the rules they meet (Payload, Next.js, React, pure,
// UI libraries); a purpose is the finer, second dimension of the same packages: the job a library does.
// The system map groups the libraries by it, and a test fails on a runtime dependency with no purpose,
// so a new one is sorted when it is added.
//
// The purposes are not ours: each is a tag of Best of JS, a long-running curated catalog of JavaScript
// projects, and `key` is the tag's code there (https://bestofjs.org/projects?tags=<key>). Only the tags
// our dependencies need are listed. A package Best of JS lists takes the tag that names its job, not
// the framework it targets (so `react-hook-form` is Form, not React); a package it does not list takes
// the tag its closest listed peer has. A package glob (`@radix-ui/*`) is used only for a scope whose
// packages all share one job.

import { matchesSources } from './vocabulary.mjs'

/** The catalog the purposes come from. */
export const PURPOSE_TAXONOMY = { name: 'Best of JS tags', url: 'https://bestofjs.org/tags' }

/** Where a package with no purpose lands. Never listed below: a test fails while anything is in it. */
export const UNSORTED_PURPOSE = {
  key: 'unsorted',
  name: 'Unsorted',
  packages: [],
}

/** Each purpose: the Best of JS tag code, its name there, and the package names or globs it holds. */
export const PACKAGE_PURPOSES = [
  { key: 'fullstack', name: 'Full-stack framework', packages: ['next', 'server-only'] },
  { key: 'framework', name: 'UI Framework', packages: ['react', 'react-dom'] },
  {
    key: 'cms',
    name: 'CMS',
    packages: [
      'payload',
      '@payloadcms/next',
      '@payloadcms/ui',
      '@payloadcms/admin-bar',
      '@payloadcms/live-preview-react',
      '@payloadcms/plugin-form-builder',
      '@payloadcms/plugin-nested-docs',
      '@payloadcms/plugin-redirects',
      '@payloadcms/plugin-search',
      '@payloadcms/plugin-seo',
    ],
  },
  { key: 'sql', name: 'SQL', packages: ['@payloadcms/db-sqlite', '@libsql/client'] },
  { key: 'graphql', name: 'GraphQL', packages: ['graphql'] },
  { key: 'rich-text-editor', name: 'Rich text editor', packages: ['@payloadcms/richtext-lexical'] },
  { key: 'md', name: 'Markdown', packages: ['markdown-to-jsx'] },
  { key: 'highlight', name: 'Syntax highlighting', packages: ['prism-react-renderer'] },
  { key: 'email', name: 'Email', packages: ['@payloadcms/email-nodemailer'] },
  { key: 'ai', name: 'AI', packages: ['@payloadcms/plugin-mcp'] },
  {
    key: 'auth',
    name: 'Authentication / Authorization',
    packages: ['@simplewebauthn/*', 'openid-client', '@node-oauth/oauth2-server'],
  },
  { key: 'headless', name: 'Headless components', packages: ['@radix-ui/*'] },
  {
    key: 'classname',
    name: 'ClassName',
    packages: ['class-variance-authority', 'clsx', 'tailwind-merge'],
  },
  { key: 'icon', name: 'Icon set', packages: ['lucide-react'] },
  { key: 'chart', name: 'Charting', packages: ['@visx/*'] },
  { key: 'form', name: 'Form', packages: ['react-hook-form', '@hookform/resolvers'] },
  { key: 'validation', name: 'Validation', packages: ['zod'] },
  { key: 'image', name: 'Image processing', packages: ['sharp'] },
  { key: 'compiler', name: 'Compiler', packages: ['typescript'] },
  { key: 'config', name: 'Configuration', packages: ['cross-env'] },
]

/** The purpose of an import specifier such as `next/cache` or `@radix-ui/react-tabs`, or the unsorted one. */
export function packagePurpose(specifier) {
  return (
    PACKAGE_PURPOSES.find((purpose) => matchesSources(purpose.packages, specifier)) ??
    UNSORTED_PURPOSE
  )
}
