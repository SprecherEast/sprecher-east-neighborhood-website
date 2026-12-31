/**
 * What a call hands a function through its parameters (#2003), so a function the followed code
 * calls through a parameter (`keep(req)`) can be followed to the code that was passed in.
 *
 * One rule: once a call has given a parameter an argument, that argument is the value and the
 * values entry files pass are never used for it. The argument is resolved as far as it can be: a
 * written-out property, a shorthand, a rename, a nested pattern, a spread of a `const` object, a
 * `const` holding an object, and an outer function's own parameter (through what the call that
 * led to it gave). Whatever cannot be resolved is a value `{ unresolved }`, which the reach names
 * as not followed, so a row never shows a guess and never shows a silent gap.
 */
import ts from 'typescript'

import { targetSymbol, unwrapped, walkAll } from './ast.mjs'

/** The marker in a walk's bindings for a binding (a parameter or a name in its pattern), by its id. */
export const given = (id) => `\0given ${id}`

/** The most calls a value may be handed through before it is named as not followed. */
const MAX_DEPTH = 4

const UNRESOLVED = [{ unresolved: true }]
/** Whether a declaration is a name of a parameter: the parameter, or a name in its pattern. */
export function isParameterName(declaration) {
  let node = declaration
  while (ts.isBindingElement(node)) node = node.parent.parent
  return ts.isParameter(node)
}

/** The name of a property in an object literal, a binding pattern or a type; undefined when computed. */
const keyOf = (name) =>
  name && (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) ? name.text : undefined

/**
 * `{ bind, handed }` for one run. `entryArguments(declaration)` gives, for a parameter, each
 * `{ parameter, argument }` the entry files and the config pass for it.
 */
export function createBoundValues({ checker, entryArguments }) {
  const stored = new Map()
  const sets = new Map()
  const ids = new WeakMap()
  let lastId = 0

  /** A binding's id: bindings are told apart by their declaration, never by the text of the name. */
  const idOf = (declaration) => {
    if (!ids.has(declaration)) ids.set(declaration, ++lastId)
    return ids.get(declaration)
  }

  const depths = new Map()
  /** How many calls deep a set of records is: the sets its bindings hold are inside it. */
  const depthOf = (records) =>
    1 +
    Math.max(
      0,
      ...records.flatMap((r) =>
        r.unresolved ? [] : [...r.bindings.values()].map(([id]) => depths.get(id) ?? 0),
      ),
    )

  /** Whether a node names a parameter, which only the bindings it was written under can resolve. */
  const namesParameter = (node) => {
    let found = false
    walkAll(node, (child) => {
      if (found || !ts.isIdentifier(child)) return
      found = (targetSymbol(checker, child)?.declarations ?? []).some(isParameterName)
    })
    return found
  }

  /**
   * An id for a set of records, the same for the same content, so a memo keyed by it stays sound.
   * A value that names no parameter needs no bindings, so it is the same however it was reached.
   * Sets that nest more than a few calls deep (a function that calls itself with a new argument)
   * are named as not followed, so a walk always ends.
   */
  const intern = (records) => {
    const plain = records.map((r) =>
      r.unresolved || r.bindings.size === 0 || namesParameter(r.node)
        ? r
        : { node: r.node, bindings: new Map() },
    )
    const deep = depthOf(plain) > MAX_DEPTH
    const kept = deep ? UNRESOLVED : plain
    const signature = kept
      .map((r) =>
        r.unresolved
          ? 'unresolved'
          : `${r.node.getSourceFile().fileName}:${r.node.pos}:${JSON.stringify([...r.bindings])}`,
      )
      .join('|')
    if (!sets.has(signature)) {
      sets.set(signature, sets.size + 1)
      stored.set(sets.get(signature), kept)
      depths.set(sets.get(signature), depthOf(kept))
    }
    return sets.get(signature)
  }

  const entries = new Map()
  /** The records for a binding from the calls entry files make: used when the walk did not call it. */
  const fromEntries = (declaration) => {
    if (!entries.has(declaration)) {
      entries.set(
        declaration,
        entryArguments(declaration).flatMap(
          ({ parameter, argument }) =>
            valuesOf(parameter, argument, new Map()).get(declaration) ?? [],
        ),
      )
    }
    return entries.get(declaration)
  }

  /** The records a binding stands for: what the call being followed gave it, else the entries'. */
  const recordsOf = (declaration, bindings) => {
    const marked = bindings.get(given(idOf(declaration)))
    return marked ? stored.get(marked[0]) : fromEntries(declaration)
  }

  /** What an expression stands for as a value: itself, or what an outer parameter was given. */
  function resolveValue(expression, bindings) {
    const value = unwrapped(expression)
    if (ts.isSpreadElement(value)) return UNRESOLVED
    if (ts.isIdentifier(value)) {
      const declaration = targetSymbol(checker, value)?.declarations?.find(isParameterName)
      if (declaration && ts.isIdentifier(declaration.name)) return recordsOf(declaration, bindings)
    }
    return [{ node: expression, bindings }]
  }

  /** The records for `key` of an object an expression stands for; null when it has no such key. */
  function propertyOf(expression, key, bindings, depth = 0) {
    const value = unwrapped(expression)
    if (depth > 8) return UNRESOLVED
    if (ts.isObjectLiteralExpression(value)) {
      for (const p of [...value.properties].reverse()) {
        if (ts.isSpreadAssignment(p)) {
          const found = propertyOf(p.expression, key, bindings, depth + 1)
          if (found) return found
        } else if (!p.name || keyOf(p.name) === undefined) {
          return UNRESOLVED
        } else if (keyOf(p.name) === key) {
          if (ts.isPropertyAssignment(p)) return resolveValue(p.initializer, bindings)
          if (ts.isShorthandPropertyAssignment(p)) return resolveValue(p.name, bindings)
          return ts.isMethodDeclaration(p) ? [{ node: p, bindings }] : UNRESOLVED
        }
      }
      return null
    }
    if (!ts.isIdentifier(value)) return UNRESOLVED
    const declaration = targetSymbol(checker, value)?.declarations?.[0]
    if (!declaration) return UNRESOLVED
    if (isParameterName(declaration) && ts.isIdentifier(declaration.name)) {
      const each = recordsOf(declaration, bindings).map((record) =>
        record.unresolved ? UNRESOLVED : propertyOf(record.node, key, record.bindings, depth + 1),
      )
      const found = each.filter(Boolean).flat()
      return found.length > 0 ? found : null
    }
    const holder = ts.isVariableDeclaration(declaration) && declaration.initializer
    const constant = holder && ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const
    return constant ? propertyOf(declaration.initializer, key, bindings, depth + 1) : UNRESOLVED
  }

  /** The bindings with a name in a pattern: each element with an identifier name, nested ones too. */
  const namedIn = (pattern) =>
    ts.isIdentifier(pattern)
      ? []
      : pattern.elements.flatMap((e) =>
          ts.isOmittedExpression(e) ? [] : ts.isIdentifier(e.name) ? [e] : namedIn(e.name),
        )

  /**
   * What a call gives each binding of a parameter or pattern element: a `Map` from the declaration
   * to its records. The argument, else the default, else nothing (`undefined` runs nothing). A
   * missing key of an object takes the element's default the same way.
   */
  function valuesOf(binding, argument, bindings) {
    const out = new Map()
    const names = ts.isIdentifier(binding.name) ? [binding] : namedIn(binding.name)
    const setAll = (records) => names.forEach((name) => out.set(name, records))
    const supplied = argument ?? binding.initializer
    if (supplied && ts.isSpreadElement(supplied)) {
      setAll(UNRESOLVED)
    } else if (ts.isIdentifier(binding.name)) {
      out.set(binding, supplied ? resolveValue(supplied, bindings) : [])
    } else if (!ts.isObjectBindingPattern(binding.name)) {
      setAll(UNRESOLVED)
    } else {
      setAll([])
      for (const element of binding.name.elements) {
        const key = keyOf(element.propertyName ?? element.name)
        const found =
          element.dotDotDotToken || key === undefined
            ? UNRESOLVED
            : supplied
              ? propertyOf(supplied, key, bindings)
              : null
        const records =
          found ?? (element.initializer ? resolveValue(element.initializer, bindings) : [])
        if (ts.isIdentifier(element.name)) {
          out.set(element, records)
          continue
        }
        // A nested pattern: each record is the object its names are read from
        const inner = namedIn(element.name)
        for (const record of records) {
          const got = record.unresolved
            ? new Map(inner.map((name) => [name, UNRESOLVED]))
            : valuesOf(element, record.node, record.bindings)
          for (const [name, more] of got) out.set(name, [...(out.get(name) ?? []), ...more])
        }
      }
    }
    return out
  }

  return {
    /**
     * The bindings a call adds: for every binding of every parameter of the function it calls, a
     * marker holding the id of what the call gave it. A missing argument is the parameter's
     * default, or nothing; the entry files' values are for a function reached without a call.
     */
    bind(parameters, args, bindings) {
      const bound = new Map()
      // An argument list with a spread says nothing exact about the parameters from there on
      const spread = args.find((argument) => ts.isSpreadElement(argument))
      for (const [i, parameter] of parameters.entries()) {
        const spreads = spread && args.indexOf(spread) <= i
        for (const [declaration, records] of valuesOf(
          parameter,
          spreads ? spread : args[i],
          bindings,
        )) {
          bound.set(given(idOf(declaration)), [intern(records)])
        }
      }
      return bound
    },
    /** The records a binding stands for in a walk: its call's argument, else the entries'. */
    handed: recordsOf,
  }
}
