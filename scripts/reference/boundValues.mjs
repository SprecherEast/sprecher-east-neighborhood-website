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

import { targetSymbol, unwrapped } from './ast.mjs'

/** The marker in a walk's bindings for a name a call gave an argument. */
export const given = (name) => `\0given ${name}`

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

  /** The records for a name an entry file's call gave, resolved in no walk's bindings. */
  const entries = new Map()
  const fromEntries = (declaration) => {
    if (!entries.has(declaration)) {
      const name = declaration.name.text
      entries.set(
        declaration,
        entryArguments(declaration).flatMap(
          ({ parameter, argument }) => namesOf(parameter, argument, new Map()).get(name) ?? [],
        ),
      )
    }
    return entries.get(declaration)
  }

  /** The records a parameter's name stands for: the call's argument, else what entry files pass. */
  const recordsOf = (declaration, bindings) => {
    const marked = bindings.get(given(declaration.name.text))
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
      const records = recordsOf(declaration, bindings)
      const each = records.map((record) =>
        record.unresolved ? UNRESOLVED : propertyOf(record.node, key, record.bindings, depth + 1),
      )
      const found = each.filter(Boolean).flat()
      return found.length > 0 ? found : null
    }
    const holder = ts.isVariableDeclaration(declaration) && declaration.initializer
    const constant = holder && ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const
    return constant ? propertyOf(declaration.initializer, key, bindings, depth + 1) : UNRESOLVED
  }

  /** Every name in a binding pattern, each with the records the argument gives it. */
  function namesOf(parameter, argument, bindings, names = new Map()) {
    const pattern = parameter.name
    const give = (name, records) => names.set(name, records ?? [])
    const unresolvedAll = (target) => {
      if (ts.isIdentifier(target)) give(target.text, UNRESOLVED)
      else target.elements.forEach((e) => !ts.isOmittedExpression(e) && unresolvedAll(e.name))
    }
    if (!argument || ts.isSpreadElement(argument)) {
      unresolvedAll(pattern)
    } else if (ts.isIdentifier(pattern)) {
      give(pattern.text, resolveValue(argument, bindings))
    } else if (ts.isObjectBindingPattern(pattern)) {
      for (const element of pattern.elements) {
        const key = keyOf(element.propertyName ?? element.name)
        const found =
          element.dotDotDotToken || key === undefined
            ? UNRESOLVED
            : propertyOf(argument, key, bindings)
        if (ts.isIdentifier(element.name)) give(element.name.text, found ?? [])
        else {
          // A nested pattern: each record is the object the inner names are read from
          const inner = (found ?? []).map((record) =>
            record.unresolved
              ? undefined
              : namesOf({ name: element.name }, record.node, record.bindings),
          )
          for (const [name] of namesIn(element.name)) {
            give(
              name,
              inner.flatMap((got) => (got ? (got.get(name) ?? []) : UNRESOLVED)),
            )
          }
        }
      }
    } else {
      unresolvedAll(pattern)
    }
    return names
  }

  const namesIn = (pattern, found = new Map()) => {
    if (ts.isIdentifier(pattern)) return found.set(pattern.text, true)
    for (const e of pattern.elements) if (!ts.isOmittedExpression(e)) namesIn(e.name, found)
    return found
  }

  return {
    /**
     * The bindings a call adds for the parameters it gives an argument: for each name of a
     * parameter, a marker holding a key to what it was given. Parameters with no argument add none.
     */
    bind(parameters, args, bindings) {
      const bound = new Map()
      for (const [i, parameter] of parameters.entries()) {
        if (!args[i]) continue
        for (const [name, records] of namesOf(parameter, args[i], bindings)) {
          const key = `${args[i].getSourceFile().fileName} ${args[i].pos} ${name}`
          stored.set(key, records)
          bound.set(given(name), [key])
        }
      }
      return bound
    },
    /** The records a parameter's name stands for in a walk: its call's argument, else the entries'. */
    handed: recordsOf,
  }
}
