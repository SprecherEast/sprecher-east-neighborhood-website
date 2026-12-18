// Dependency rules between groups (record 2.1).

import { rule } from './rule.mjs'
import { GENERATED_TYPES_ALIAS, PAYLOAD_SITE_FOLDER } from './vocabulary.mjs'

// G10's one listed exception, as the adapter kit names it: `site/` (#1865)
const SITE_FOLDER = PAYLOAD_SITE_FOLDER.slice('src/platform/payload/'.length)

export const GROUPS_RULES = [
  rule(
    'G1',
    'A business area never imports another business area',
    'enforced',
    'an area',
    'another area',
    'import',
  ),
  rule(
    'G2',
    'Code outside an area imports it only through its entry files',
    'enforced',
    'code outside an area',
    'an area, except its entry files',
    'import',
  ),
  rule(
    'G3',
    'Kernel, design system and platform services import no business area and not the app shell',
    'enforced',
    'kernel, design system, platform services',
    'business areas, app shell',
    'import',
  ),
  rule(
    'G4',
    "Only `payload.config.ts` imports an area's `cms.ts`",
    'enforced',
    'any file but payload.config.ts',
    "an area's cms.ts",
    'import',
    { allowed: 'payload.config.ts' },
  ),
  rule(
    'G5',
    'The app shell runs no Payload itself',
    'enforced',
    'app shell',
    'Payload runtime',
    'import',
    { allowed: '2 routes: preview, seed' },
  ),
  rule(
    'G6',
    'The shared kernel imports only itself and listed pure libraries; type-only imports count',
    'baselined',
    'shared kernel',
    'anything but itself and zod',
    'import',
    {
      replacement:
        'Our own ImageRef and RichTextValue, our own slug helper; Payload-shaped helpers move to the Payload adapter kit, cn to the design system',
      items: [1, 2, 3, 4],
    },
  ),
  rule(
    'G7',
    'The design system imports the kernel and its own UI libraries; no Payload, generated types or platform services',
    'baselined',
    'design system',
    'Payload, generated types, platform services',
    'import',
    {
      replacement:
        'Admin bar and live preview move to the Payload adapter kit; Media takes ImageRef',
      items: [24],
    },
  ),
  rule(
    'G8',
    'Among platform services, only the Payload adapter kit, the rich-text adapter and the email adapter import Payload packages',
    'enforced',
    'other platform services',
    'Payload packages',
    'import',
  ),
  rule(
    'G9',
    'Generated Payload types appear only in data/, cms/, the Payload adapter kit, the rich-text adapter, payload.config.ts and the seed; type-only imports count',
    'baselined',
    'everything else',
    GENERATED_TYPES_ALIAS,
    'import',
    {
      replacement: 'Our own domain types and mappers in data/; the shell reads through the areas',
      items: [1, 10, 24, 27, 28],
    },
  ),
  rule(
    'G10',
    `The app shell imports from platform services only through what they export for it, never the Payload adapter kit, except its \`${SITE_FOLDER}\` folder`,
    'baselined',
    'app shell',
    `the Payload adapter kit, except its ${SITE_FOLDER} folder`,
    'import',
    {
      replacement: 'Pure parts move to the kernel; the shell reads through the areas',
      items: [29],
    },
  ),
]
