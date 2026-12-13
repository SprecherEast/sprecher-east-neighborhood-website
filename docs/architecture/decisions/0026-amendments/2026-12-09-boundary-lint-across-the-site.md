# Boundary lint on across the whole site

- **Date:** 2026-12-09
- **Issues and PRs:** #1820

The owner's decision of 2026-12-08 to switch the boundary lint on across the whole site before more refactoring (#1820): the import rules G6, G7, G9, G10, L1, L3, L4, L6, L10 and L12 become **B**, enforced in every area with a tracked baseline of today's breaks that may only shrink (2.4, lint side); L10 now covers server components reading `data/`, as written; L1 refuses Node built-ins. The exact ratchet of 2.4 stays a later step.
