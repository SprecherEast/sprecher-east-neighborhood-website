/** Whether a `const` is made by a call (`keepSenders(flowsFor)`), which gives the value it holds. */
const holdsCall = (declaration) =>
  declaration.initializer && ts.isCallExpression(unwrapped(declaration.initializer))

/**
 * Whether a call gives a port: an object whose members are all functions (the flows of one
 * request), read for a member or not. Each member then runs where it is called, through the port,
 * so what the call is given for it says nothing about which member does. A function, a list, a
 * tuple, a promise or a text is not a port: what it gives is followed.
 */
const givesPort = (checker, call) => {
  const type = checker.getTypeAtLocation(call)
  const members = type.getProperties()
  const object = (type.flags & ts.TypeFlags.Object) !== 0
  const list = checker.isArrayType(type) || checker.isTupleType(type)
  if (!object || list || type.getCallSignatures().length > 0 || type.getProperty('then')) {
    return false
  }
  const read = ts.isPropertyAccessExpression(call.parent) && call.parent.expression === call
  const functions = members.every(
    (member) => checker.getTypeOfSymbolAtLocation(member, call).getCallSignatures().length > 0,
  )
  return members.length > 0 && (functions || read)
}

/** Whether a declaration is written inside a node. */
const contains = (node, declaration) =>
  declaration.getSourceFile() === node.getSourceFile() &&
  declaration.pos >= node.pos &&
  declaration.end <= node.end

/** The functions named `name` in a file: a declaration, or a `const` holding an arrow or function. */
function namedFunctions(sourceFile, name) {
  const found = []
  walkAll(sourceFile, (node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) found.push(node)
    const holds =
      ts.isVariableDeclaration(node) &&
      node.name.text === name &&
      node.initializer &&
      isPlainFunction(node.initializer)
    if (holds) found.push(node.initializer)
  })
  return found
}

/**
 * The collections a tool or task reaches through Payload's Local API (#1461), found by following
 * the calls from its handler in the source, with each operation and whether access is checked.
 */
import path from 'node:path'
import ts from 'typescript'

import { commentAround } from './callComments.mjs'
import {
  enclosingFunction,
  functionOf,
  isBroad,
  isEntryFile,
  isPlainFunction,
  isSource,
  knownSlugsIn,
  literalValues,
  memberCode,
  memberFunctions,
  narrowableStore,
  property,
  propertyValues,
  relativeTo,
  spreadProperty,
  storeOf,
  targetSymbol,
  unwrapped,
  valueOf,
  walkAll,
  walkExcept,
} from './ast.mjs'
import { implementationFinder, isPortMember, portName } from './implementations.mjs'
import { injectedFunctions } from './injectedFunctions.mjs'

const OPERATIONS = {
  find: 'read',
  findByID: 'read',
  findOne: 'read',
  count: 'read',
  findVersions: 'read',
  findVersionByID: 'read',
  findGlobal: 'read',
  findGlobalVersions: 'read',
  create: 'create',
  duplicate: 'create',
  update: 'update',
  updateOne: 'update',
  updateMany: 'update',
  updateGlobal: 'update',
  restoreVersion: 'update',
  delete: 'delete',
  deleteOne: 'delete',
  deleteMany: 'delete',
}

/** The calls it counts, for the pages to list. */
export const COUNTED_CALLS = Object.keys(OPERATIONS)

/** A call on a global names it with `slug`; every other call names a collection with `collection`. */
const GLOBAL_CALLS = new Set(['findGlobal', 'findGlobalVersions', 'updateGlobal'])

/** `payload.find(…)` or `req.payload.db.deleteMany(…)`: the method name and whether it is on `db`. */
function payloadMethod(call) {
  const callee = call.expression
  if (!ts.isPropertyAccessExpression(callee) || !(callee.name.text in OPERATIONS)) return undefined
  const owner = callee.expression
  const onDb = ts.isPropertyAccessExpression(owner) && owner.name.text === 'db'
  const base = onDb ? owner.expression : owner
  const isPayload =
    (ts.isIdentifier(base) && base.text === 'payload') ||
    (ts.isPropertyAccessExpression(base) && base.name.text === 'payload')
  return isPayload ? { method: callee.name.text, onDb } : undefined
}

/**
 * Whether a Local API call checks access. Payload's Local API skips the check unless the call says
 * `overrideAccess: false`; `payload.db` never checks it.
 */
function accessOf(checker, argument, onDb) {
  if (onDb) return 'bypassed'
  const flag = spreadProperty(checker, argument, 'overrideAccess')
  if (!flag) return 'bypassed'
  const value = valueOf(flag)
  if (value.kind === ts.SyntaxKind.FalseKeyword) return 'checked'
  return value.kind === ts.SyntaxKind.TrueKeyword ? 'bypassed' : 'depends on a value'
}

/** The functions in `entryFile` that start a tool or task: its `handler`, picked by `name` when given. */
function entryHandlers(checker, sourceFile, name) {
  const holders = []
  walkAll(sourceFile, (node) => {
    if (ts.isObjectLiteralExpression(node) && property(node, 'handler')) holders.push(node)
  })
  const named = holders.filter((node) =>
    ['name', 'slug'].some((key) => {
      const p = property(node, key)
      return p && propertyValues(checker, p).includes(name)
    }),
  )
  return (name && named.length > 0 ? named : holders).map((node) => {
    const handler = property(node, 'handler')
    return ts.isMethodDeclaration(handler) ? handler : valueOf(handler)
  })
}

/** The known collections an argument stands for: a named constant, or a parameter bound above. */
function argumentSlugs({ checker, knownSlugs }, argument, bindings) {
  if (ts.isIdentifier(argument) && bindings.has(argument.text)) return bindings.get(argument.text)
  if (!ts.isIdentifier(argument) && !ts.isPropertyAccessExpression(argument)) return []
  return knownSlugsIn(literalValues(checker, argument), knownSlugs)
}

/**
 * The collections an argument binds a parameter of the function it is passed to: those it stands
 * for, or a quoted name (`deleteExpiredRows('passkey-challenges', …)`), which only says something
 * once the function's own calls show what it does with it.
 */
function parameterSlugs(context, argument, bindings) {
  if (!argument) return []
  const quoted = ts.isStringLiteralLike(argument) && context.knownSlugs.has(argument.text)
  return quoted ? [argument.text] : argumentSlugs(context, argument, bindings)
}

/** The marker in the bindings of a parameter the call being followed gave an argument. */
const given = (name) => `\0given ${name}`

/**
 * What a call's argument gives each name of a parameter, as `[name, expression]`: the argument
 * itself for a plain parameter. For a destructured one, the matching property of an object
 * literal, or else the whole argument (a variable holding the object).
 */
function namesGiven(parameter, argument) {
  if (!argument) return []
  if (ts.isIdentifier(parameter.name)) return [[parameter.name.text, argument]]
  if (!ts.isObjectBindingPattern(parameter.name)) return []
  return parameter.name.elements
    .filter((element) => ts.isIdentifier(element.name))
    .flatMap((element) => {
      const key = (element.propertyName ?? element.name).getText()
      if (!ts.isObjectLiteralExpression(argument)) return [[element.name.text, argument]]
      const given = argument.properties.find((p) => p.name?.getText() === key)
      const value = given && ts.isPropertyAssignment(given) ? given.initializer : given
      return value ? [[element.name.text, value]] : []
    })
}

/** The parameters of a function a call goes to, bound to the collections the call passes in. */
function bindParameters(context, declaration, call, bindings) {
  const fn = functionOf(declaration, context.checker) ?? declaration
  const bound = new Map()
  for (const [i, parameter] of (fn?.parameters ?? []).entries()) {
    const slugs = parameterSlugs(context, call.arguments[i], bindings)
    if (slugs.length > 0 && ts.isIdentifier(parameter.name)) bound.set(parameter.name.text, slugs)
    for (const [name, value] of namesGiven(parameter, call.arguments[i])) {
      // The marker holds a key to the expression, kept for the run, so the bindings stay plain
      const key = `${value.getSourceFile().fileName} ${value.pos}`
      context.values.set(key, value)
      bound.set(given(name), [key])
    }
  }
  return bound
}

/** The collections found so far, with each one's operations and the reasons for a bypass. */
function createNotes() {
  const found = new Map()
  const ports = new Map()
  /** A port whose implementation the source does not show: listed, so the page never hides it. */
  const notFollowed = (port, file) => ports.set(`${port} ${file}`, { port, file })
  const note = (collection, label, why) => {
    const entryFor = found.get(collection) ?? { operations: new Set(), why: [] }
    if (label) entryFor.operations.add(label)
    if (why && !entryFor.why.some((w) => w.text === why.text && w.operation === why.operation)) {
      entryFor.why.push(why)
    }
    found.set(collection, entryFor)
  }
  const result = () =>
    [...found]
      .map(([collection, { operations, why }]) => ({
        collection,
        operations: [...operations].sort(),
        why: why.sort(
          (a, b) => a.operation.localeCompare(b.operation) || a.text.localeCompare(b.text),
        ),
      }))
      .sort((a, b) => a.collection.localeCompare(b.collection))
      .concat(
        [...ports.values()]
          .sort((a, b) => a.port.localeCompare(b.port) || a.file.localeCompare(b.file))
          .map((entry) => ({ ...entry, operations: [], why: [] })),
      )
  return { note, notFollowed, result }
}

/** The declarations in `src/` of the function a call goes to, through an import. */
function calledDeclarations(checker, root, call) {
  const callee = call.expression
  const target = targetSymbol(checker, ts.isPropertyAccessExpression(callee) ? callee.name : callee)
  return (target?.declarations ?? []).filter((declaration) =>
    isSource(declaration.getSourceFile().fileName, root),
  )
}

/**
 * The collections a tool or task reaches through Payload's Local API (`find`, `create`, `update`,
 * `delete`, also on `payload.db`), with each operation and whether access is checked. It starts
 * at the `handler` of the object in `entryFile` named `name`, and follows the functions the
 * handler calls, in any file of `src/`: not the whole file. With `hook`, it starts at the
 * function of that name in `entryFile` instead (a schedule hook, which has no `handler`). With
 * `configFile`, the functions that file passes to a function of `entryFile` are followed too. Only calls whose `collection` is a
 * known string count. A call to anything else (a helper) counts when it is given a named
 * constant whose value is one of `knownSlugs`; no operation is known for it. `why` holds the doc
 * comment of the function around a call that says `overrideAccess: true`. A function called
 * through a parameter is followed to what an entry file or the config passes in for it, and a `const` holding a
 * factory's call, through the factory. A function passed in any other way is not followed, and neither are
 * the hooks a write sets off. Sorted by collection.
 * A call on a port whose implementation is not in the source adds an entry with `port` and `file`
 * in place of `collection`, after the collections, so a page names it rather than leaving it out.
 */
export function findCollectionCalls(
  program,
  root,
  entryFile,
  { name, hook, configFile, knownSlugs = new Set() } = {},
) {
  const checker = program.getTypeChecker()
  const entry = program.getSourceFile(path.join(root, entryFile))
  if (!entry) return []
  const context = { checker, knownSlugs, values: new Map() }
  const { note, notFollowed, result } = createNotes()
  const seen = new Map()
  const implementations = implementationFinder(program, root, knownSlugs)
  // The store a port member is implemented in: the function that builds it runs, so its code
  // counts. Its other members count too, unless the store passes `narrowableStore`, which means no
  // member can run another: then the members written in it that the call does not name are left out
  const visitStore = (member, code, bindings) => {
    const store = storeOf(member)
    if (!store) return
    const around = enclosingFunction(store)
    if (narrowableStore(checker, store)) {
      const others = memberFunctions(store)
      others.delete(code)
      visit(around, bindings, others)
      return
    }
    visit(ts.isSourceFile(around) ? store : around, bindings)
    for (const each of memberCode(checker, store)) visit(each, bindings)
  }
  // A call on a port's type goes to the code that implements it, bound as its factory's calls
  // bind it. A port member whose implementation is not found is named, unless it is optional and
  // no object typed as the port, and no assignment, gives it a value in the source
  const follow = (call, bindings) => {
    for (const declaration of calledDeclarations(checker, root, call)) {
      const found = implementations(declaration)
      const unseen = found.length === 0 && isPortMember(declaration) && !payloadMethod(call)
      const runsNothing = declaration.questionToken && !implementations.given(declaration)
      if (unseen && !runsNothing) {
        notFollowed(portName(declaration), relativeTo(root, declaration.getSourceFile().fileName))
      }
      for (const { code, member, bindings: bound } of found) {
        const all = new Map([...bound, ...bindParameters(context, code, call, bindings)])
        visitStore(member, code, all)
        visit(code, all)
      }
      visit(declaration, bindParameters(context, declaration, call, bindings))
      // A function called through a parameter runs what the source passes in for it. Not when
      // the call gives a port: the implementation of the member called, found above, is what runs
      // The value is the argument the call being followed gave that parameter, if it gave one
      if (!givesPort(checker, call)) {
        const handed = bindings.get(given(declaration.name?.getText()))
        const values = handed
          ? handed.map((key) => context.values.get(key))
          : implementations.supplied(declaration)
        for (const value of values) visitValue(value)
      }
    }
  }
  // A value handed over (a function, or the name of a `const` holding a factory's call or an
  // object of functions) runs where it is called: its own code is followed, and so is each such
  // `const` it names
  const handedOver = new Set()
  const visitValue = (value) => {
    if (handedOver.has(value)) return
    handedOver.add(value)
    visit(value)
    walkAll(value, (child) => {
      if (!ts.isIdentifier(child)) return
      for (const declaration of targetSymbol(checker, child)?.declarations ?? []) {
        if (!isSource(declaration.getSourceFile().fileName, root) || contains(value, declaration)) {
          continue
        }
        const fn = functionOf(declaration, checker)
        const held = ts.isVariableDeclaration(declaration) && declaration.initializer
        if (fn) visit(fn)
        else if (held && holdsCall(declaration)) visit(declaration)
        else if (held) visitValue(declaration.initializer)
      }
    })
  }
  // A function passed to a call by name runs there: one written outside the code being walked is
  // followed (one inside it is walked with it already)
  const followPassed = (call, walked) => {
    for (const argument of call.arguments) {
      const value = unwrapped(argument)
      const named = ts.isPropertyAccessExpression(value) ? value.name : value
      if (!ts.isIdentifier(named)) continue
      for (const declaration of targetSymbol(checker, named)?.declarations ?? []) {
        const fn = functionOf(declaration, checker)
        if (!fn || !isSource(fn.getSourceFile().fileName, root)) continue
        const sameFile = fn.getSourceFile() === walked.getSourceFile()
        if (!(sameFile && fn.pos >= walked.pos && fn.end <= walked.end)) visit(fn)
      }
    }
  }
  const onPayloadCall = (call, payload, bindings) => {
    const argument = call.arguments[0]
    const key = GLOBAL_CALLS.has(payload.method) ? 'slug' : 'collection'
    const collection = spreadProperty(checker, argument, key)
    const access = accessOf(checker, argument, payload.onDb)
    const operation = OPERATIONS[payload.method]
    const text = access === 'bypassed' ? commentAround(call) : ''
    const named = collection && ts.isIdentifier(valueOf(collection)) ? valueOf(collection).text : ''
    const values = bindings.get(named) ?? (collection ? propertyValues(checker, collection) : [])
    // A call that takes any collection (the type is all of them) says nothing about one
    const broad = !bindings.has(named) && isBroad(values, knownSlugs)
    for (const slug of broad ? [] : values) {
      note(slug, `${operation} (access ${access})`, text ? { operation, text } : undefined)
    }
  }
  const onCall = (call, bindings, walked) => {
    const payload = payloadMethod(call)
    if (payload && call.arguments[0] && ts.isObjectLiteralExpression(call.arguments[0])) {
      onPayloadCall(call, payload, bindings)
    } else if (!payload) {
      for (const argument of call.arguments) {
        for (const value of argumentSlugs(context, argument, bindings)) note(value)
      }
    }
    follow(call, bindings)
    // A call in an entry file only binds what it is given: the code it makes calls that, through
    // a port or a parameter, and is followed there
    if (!isEntryFile(relativeTo(root, call.getSourceFile().fileName))) followPassed(call, walked)
  }
  /**
   * Walks all of a function's code, the functions written inside it included, as on `main`. Only
   * a port's store gives `skipped`: the members written in it that the port call does not name.
   */
  function visit(node, bindings = new Map(), skipped = new Set()) {
    const key = JSON.stringify([[...skipped].map((n) => n.pos).sort((x, y) => x - y), ...bindings])
    const keys = seen.get(node) ?? new Set()
    if (keys.has(key)) return
    seen.set(node, keys.add(key))
    // A `const` or property holding a function, or naming one, runs that function's own code
    const code = functionOf(node, checker) ?? node
    const onNode = (child) => {
      if (ts.isCallExpression(child)) onCall(child, bindings, code)
    }
    walkExcept(code, onNode, skipped)
  }

  const starts = hook
    ? namedFunctions(entry, hook)
    : [
        ...entryHandlers(checker, entry, name),
        ...(configFile ? injectedFunctions(program, root, entryFile, configFile) : []),
      ]
  for (const start of starts) visit(start)
  return result()
}

/** ` (create, read)` after a collection name, or says no operation is shown for it. */
export const operationsSuffix = (operations) =>
  operations.length > 0 ? ` (${operations.join(', ')})` : ' (operation not shown)'
