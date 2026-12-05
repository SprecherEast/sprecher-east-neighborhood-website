// The architecture model, written once: groups, areas, layers, package families, the rules
// between them, and `classify(path)`. The source is decision record 0026
// (docs/architecture/decisions/0026-architecture-model.md). This is the single entry; the parts
// are vocabulary.mjs, classify.mjs and rules.mjs. Nothing imports it yet; the lint config and the
// map scanner will (phase one, later issues).

export * from './vocabulary.mjs'
export * from './classify.mjs'
export * from './rules.mjs'
