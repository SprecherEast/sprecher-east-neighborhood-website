// The architecture model, written once: groups, areas, layers, package families, the rules
// between them, and `classify(path)`. The source is decision record 0026
// (docs/architecture/decisions/0026-architecture-model.md). This is the single entry; the parts
// are vocabulary.mjs, classify.mjs and rules.mjs. The boundary lint config (eslint.boundaries.config.mjs)
// reads its names from it; the map scanner will (phase one, later issue).

export * from './vocabulary.mjs'
export * from './classify.mjs'
export * from './rules.mjs'
