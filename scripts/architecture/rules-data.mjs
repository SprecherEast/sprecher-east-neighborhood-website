// Data rules (record 2.3).

import { rule } from './rule.mjs'

export const DATA_RULES = [
  rule(
    'D1',
    'Every content type has exactly one owner: an area, or the shared content base',
    'enforced',
    'a content type',
    'its owner',
    'data',
  ),
  rule(
    'D2',
    "A field that points at another area's content type is a declared data link: the owner lists it in its contract",
    'new',
    'a relation field',
    "another area's content type",
    'data',
    {
      replacement:
        "Consumer points at the owner's published contract (a reference type); categories point at the content base",
      items: [21],
    },
  ),
  rule(
    'D3',
    "An area's data/ and cms/ never query or write another area's content type, or the shared content base's tables other than through its port",
    'new',
    'data/, cms/',
    "another area's content type",
    'data',
    {
      replacement:
        "Categories read through the content base's port; users through Accounts's contract; Events and News expose suggestion intake",
      items: [22, 23],
    },
  ),
]
