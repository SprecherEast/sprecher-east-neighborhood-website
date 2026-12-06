// The architecture model, written once: groups, areas, layers, package families and purposes, the rules
// between them, and `classify(path)`. The source is decision record 0026
// (docs/architecture/decisions/0026-architecture-model.md). This is the single entry; the parts
// are vocabulary.mjs, classify.mjs, rules.mjs, ports.mjs and purposes.mjs. The boundary lint config
// (eslint.boundaries.config.mjs) reads its names from it, and the map scanner its groups, rules,
// target ports and purposes.

export * from './vocabulary.mjs'
export * from './classify.mjs'
export * from './rules.mjs'
export * from './ports.mjs'
export * from './portInstances.mjs'
export * from './purposes.mjs'
