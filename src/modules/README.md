# Modules

The Business areas group of the [architecture model](../../docs/architecture/decisions/0026-architecture-model.md)
(the folder keeps the name `modules`). One folder per business area: `events`, `news`, `contact`, `accounts`, `verification`, `agents`,
`directory`, `roadmap` and `site`. Each holds that area's rules, data access, CMS config and components, so the folder tree reads like
the site.

- **Inside an area:** the layers Domain rules (`domain/`), Application layer (`application/`), Data access
  (`data/`), CMS schema (`cms/`) and Screens (`ui/`), with only the folders it needs, plus the entry
  files: contract `index.ts`, composition `server.ts`, server actions `actions.ts` and CMS
  registration `cms.ts`.
- **From outside:** import an area only through its entry files.
- **Between areas:** none (rule G1). An area never imports another; pages, layouts and the block
  registry in `src/app/`, and `payload.config.ts`, put areas together
  ([0008](../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md)).

Lint fails when code breaks these rules (`eslint.boundaries.config.mjs`). The full map is in
[`docs/architecture/`](../../docs/architecture/README.md#inside-a-business-area).
