/**
 * Where a call through a port goes (#2016): a tool, task or hook bound in an area's entry file
 * calls a member of a port's type (`reach(req).submitSuggestion(…)`, `desk.publish(…)`), which has
 * no body to follow. TypeScript's own "go to implementation" (the language service, over the same
 * files and options as the program) finds the code that implements that member: the flow in
 * `application/`, the adapter's store in `data/` or `platform/`. Tests and `testing/` fakes are
 * left out. A store a factory makes (`payloadSuggestions({ collection: 'posts' })`) is bound to
 * the collections the factory's own calls in the source pass it.
 */
import path from 'node:path'
import ts from 'typescript'

import {
  functionOf,
  isFunctionLike,
  isEntryFile,
  isPlainFunction,
  isSource,
  isTestFile,
  knownSlugsIn,
  literalValues,
  propertyValues,
  walkAll,
} from './ast.mjs'

const services = new WeakMap()

/** A language service over the program's own files (tests left out) and compiler options, once. */
function serviceFor(program) {
  const known = services.get(program)
  if (known) return known
  const files = program.getRootFileNames().filter((file) => !isTestFile(file))
  // The program's own text: none of it changes while the reference is written
  const text = (file) => program.getSourceFile(file)?.text ?? ts.sys.readFile(file)
  const service = ts.createLanguageService(
    {
      getScriptFileNames: () => files,
      getScriptVersion: () => '0',
      getScriptSnapshot: (file) => {
        const read = text(file)
        return read === undefined ? undefined : ts.ScriptSnapshot.fromString(read)
      },
      getCurrentDirectory: () => program.getCurrentDirectory(),
      getCompilationSettings: () => program.getCompilerOptions(),
      getDefaultLibFileName: (options) => ts.getDefaultLibFilePath(options),
      fileExists: ts.sys.fileExists,
      readFile: ts.sys.readFile,
      readDirectory: ts.sys.readDirectory,
      directoryExists: ts.sys.directoryExists,
      getDirectories: ts.sys.getDirectories,
    },
    ts.createDocumentRegistry(),
  )
  services.set(program, service)
  return service
}

/** The name of `program` a language service answer points at: an identifier or a quoted name. */
function nameAt(program, { fileName, textSpan }) {
  const sourceFile = program.getSourceFile(fileName)
  let found
  if (sourceFile) {
    walkAll(sourceFile, (node) => {
      const named = ts.isIdentifier(node) || ts.isStringLiteralLike(node)
      if (!found && named && node.getStart(sourceFile) === textSpan.start) found = node
    })
  }
  return found
}

/** The declaration an answer names: the node whose name starts there. */
const declarationAt = (program, answer) => nameAt(program, answer)?.parent

/**
 * The code an implementing declaration runs: its function, or what its property names or holds.
 * Nothing when it names something that is not a function, or a value passed in as a parameter, so
 * the port is named as not followed.
 */
function codeOf(checker, declaration) {
  if (isFunctionLike(declaration)) return declaration
  // A value passed in (`({ must }) …` given a parameter): its code is not known here
  if (ts.isParameter(declaration) || ts.isBindingElement(declaration)) return undefined
  const fn = functionOf(declaration, checker)
  if (fn || ts.isShorthandPropertyAssignment(declaration)) return fn
  const value =
    ts.isPropertyAssignment(declaration) || ts.isVariableDeclaration(declaration)
      ? declaration.initializer
      : undefined
  return value && ts.isIdentifier(value) ? undefined : (value ?? declaration)
}

/** A member of a type: a method or property in an interface or type literal, which has no body. */
export const isPortMember = (declaration) =>
  ts.isMethodSignature(declaration) || ts.isPropertySignature(declaration)

/** A port member's name for the page: `SubmitFlows.submit`, from its interface or type alias. */
export function portName(declaration) {
  const member = declaration.name.getText()
  let holder = declaration.parent
  while (holder && !ts.isInterfaceDeclaration(holder) && !ts.isTypeAliasDeclaration(holder)) {
    holder = holder.parent
  }
  return holder?.name ? `${holder.name.text}.${member}` : member
}

/** The name node of a function a factory's calls can be found by: a declaration, or the `const` holding it. */
function factoryName(node) {
  if (ts.isFunctionDeclaration(node)) return node.name
  const holder = node.parent
  const held = isPlainFunction(node) && holder
  return held && ts.isVariableDeclaration(holder) && ts.isIdentifier(holder.name)
    ? holder.name
    : undefined
}

/**
 * The names one call binds to collections: each parameter named alone, and each property of an
 * object passed in (`{ collection: 'posts' }` binds `collection`, wherever the factory reads it).
 */
function callBindings(checker, knownSlugs, fn, call) {
  const bound = new Map()
  for (const [i, argument] of call.arguments.entries()) {
    const parameter = fn.parameters[i]
    if (parameter && ts.isIdentifier(parameter.name)) {
      const slugs = knownSlugsIn(literalValues(checker, argument), knownSlugs)
      if (slugs.length > 0) bound.set(parameter.name.text, slugs)
    }
    if (!ts.isObjectLiteralExpression(argument)) continue
    for (const p of argument.properties) {
      const named = ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)
      const slugs = named ? knownSlugsIn(propertyValues(checker, p), knownSlugs) : []
      if (slugs.length > 0) bound.set(p.name.text, slugs)
    }
  }
  return bound
}

/** A name bound by every call, to all the collections those calls give it; unbound otherwise. */
function joinBindings(each) {
  if (each.length === 0) return new Map()
  const [first, ...rest] = each
  const joined = new Map()
  for (const [name, slugs] of first) {
    if (!rest.every((bound) => bound.has(name))) continue
    joined.set(name, [...new Set([slugs, ...rest.map((bound) => bound.get(name))].flat())].sort())
  }
  return joined
}

/** Whether a name in the source gives a member a value: `{ probe: … }`, `{ probe }`, `x.probe = …`. */
function givesValue(name) {
  const parent = name.parent
  const named =
    ts.isPropertyAssignment(parent) ||
    ts.isShorthandPropertyAssignment(parent) ||
    ts.isMethodDeclaration(parent) ||
    ts.isPropertyDeclaration(parent) ||
    ts.isGetAccessorDeclaration(parent)
  if (named) return parent.name === name
  const assigned =
    ts.isPropertyAccessExpression(parent) &&
    parent.name === name &&
    ts.isBinaryExpression(parent.parent) &&
    parent.parent.left === parent &&
    parent.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken
  return assigned
}

const finders = new WeakMap()

/**
 * `(declaration) => [{ code, member, bindings }]`: for a member of a port's type, the code that
 * implements it in the source (`member` is the declaration that gives it, such as the property of
 * a store, or a shorthand property that names it), each with the collections its enclosing
 * factories are bound to. Nothing for any other declaration. Its `given(declaration)` says whether the source gives that member a
 * value anywhere (its references, tests left out, include a property of that name in an object
 * typed as the port, or an assignment to it), whether or not that value's code is found. Answers
 * are kept for the program, so each member and factory is looked up once however many tools and
 * tasks call it.
 */
export function implementationFinder(program, root, knownSlugs = new Set()) {
  const byKey = finders.get(program) ?? new Map()
  finders.set(program, byKey)
  const key = JSON.stringify([root, [...knownSlugs].sort()])
  if (!byKey.has(key)) byKey.set(key, newFinder(program, root, knownSlugs))
  return byKey.get(key)
}

function newFinder(program, root, knownSlugs) {
  const checker = program.getTypeChecker()
  const found = new Map()
  const factories = new Map()
  const inSource = (node) => isSource(node.getSourceFile().fileName, root)
  const ask = (node, question) =>
    question(serviceFor(program), node.getSourceFile().fileName, node.getStart()) ?? []

  /** The calls in the source to a function, found by its name through each reference to it. */
  const callsTo = (fn) => {
    const name = factoryName(fn)
    return (name ? ask(name, (s, f, p) => s.getReferencesAtPosition(f, p)) : [])
      .map((reference) => nameAt(program, reference))
      .filter((node) => node && ts.isCallExpression(node.parent) && node.parent.expression === node)
      .map((node) => node.parent)
      .filter(inSource)
  }

  /** The bindings of one factory: from its calls in the source, through each reference to it. */
  const factoryBindings = (fn) => {
    if (factories.has(fn)) return factories.get(fn)
    const bound = joinBindings(
      callsTo(fn).map((call) => callBindings(checker, knownSlugs, fn, call)),
    )
    factories.set(fn, bound)
    return bound
  }

  /** The bindings of every function around a node, the innermost first. */
  const enclosingBindings = (node) => {
    const bound = new Map()
    for (let n = node.parent; n; n = n.parent) {
      if (!isFunctionLike(n)) continue
      for (const [name, slugs] of factoryBindings(n)) if (!bound.has(name)) bound.set(name, slugs)
    }
    return bound
  }

  const gives = new Map()
  const given = (declaration) => {
    if (!gives.has(declaration)) {
      const references = ask(declaration.name, (s, f, p) => s.getReferencesAtPosition(f, p))
      const answer = references
        .filter((reference) => isSource(path.resolve(reference.fileName), root))
        .map((reference) => nameAt(program, reference))
        .some((name) => name && givesValue(name))
      gives.set(declaration, answer)
    }
    return gives.get(declaration)
  }

  /**
   * The members of stores an implementing declaration is: itself, or, for a function or `const`
   * an object names by shorthand (`{ run }`, where "go to implementation" answers the `const`), each
   * such property in the source, so the store it is written in is found.
   */
  const membersNaming = (declaration) => {
    const named = ts.isVariableDeclaration(declaration) || ts.isFunctionDeclaration(declaration)
    if (!named || !declaration.name) return [declaration]
    const shorthands = ask(declaration.name, (s, f, p) => s.getReferencesAtPosition(f, p))
      .filter((reference) => isSource(path.resolve(reference.fileName), root))
      .map((reference) => nameAt(program, reference)?.parent)
      .filter((parent) => parent && ts.isShorthandPropertyAssignment(parent))
    return shorthands.length > 0 ? shorthands : [declaration]
  }

  const implementations = (declaration) => {
    if (!isPortMember(declaration) || !declaration.name) return []
    if (found.has(declaration)) return found.get(declaration)
    const answers = ask(declaration.name, (s, f, p) => s.getImplementationAtPosition(f, p))
    const pairs = new Map()
    for (const answer of answers) {
      if (!isSource(path.resolve(answer.fileName), root)) continue
      const declaration = declarationAt(program, answer)
      const code =
        declaration && !isPortMember(declaration) ? codeOf(checker, declaration) : undefined
      if (!code) continue
      for (const member of membersNaming(declaration)) {
        pairs.set(`${code.pos} ${code.getSourceFile().fileName} ${member.pos}`, { code, member })
      }
    }
    const each = [...pairs.values()].map(({ code, member }) => ({
      code,
      member,
      bindings: enclosingBindings(code),
    }))
    found.set(declaration, each)
    return each
  }

  /**
   * The expressions the source binds for a parameter, in each call to the function it belongs to
   * written in an entry file: the argument for `keeper`, or the property of the object given for a
   * destructured `{ keepersFor }`. An entry file binds a value once for the whole site; a call
   * anywhere else (a shared helper's `fn`, given a different function by each task) says nothing
   * about which one a walk reached. Nothing for any other declaration, or a function never called
   * by name.
   */
  const supplied = (declaration) => {
    const binding = ts.isBindingElement(declaration) ? declaration : undefined
    const pattern = binding?.parent
    const parameter = binding ? pattern?.parent : declaration
    if (!parameter || !ts.isParameter(parameter) || !isFunctionLike(parameter.parent)) return []
    if (binding && !ts.isObjectBindingPattern(pattern)) return []
    const index = parameter.parent.parameters.indexOf(parameter)
    const key = binding && (binding.propertyName ?? binding.name)
    return callsTo(parameter.parent)
      .filter((call) => isEntryFile(path.relative(root, call.getSourceFile().fileName)))
      .flatMap((call) => {
        const argument = call.arguments[index]
        if (!argument || !binding) return argument ? [argument] : []
        if (!ts.isObjectLiteralExpression(argument)) return []
        const given = argument.properties.find((p) => p.name && p.name.text === key.text)
        return given && ts.isPropertyAssignment(given) ? [given.initializer] : given ? [given] : []
      })
  }
  return Object.assign(implementations, { given, supplied })
}
