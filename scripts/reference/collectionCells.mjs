/**
 * How the reference pages write the collections a tool or a job task reaches (#1461): a link to
 * each content type's page with the operations found, the reasons the code gives where access is
 * bypassed, and the sentence that says which calls are counted. Shared by the tools and jobs pages.
 */
import { cell, code, fileCell } from '../content-types/render.mjs'
import { COUNTED_CALLS, operationsSuffix } from './collectionCalls.mjs'

/** The words for a port the finder could not follow (#2016), so the gap is seen, never hidden. */
export const PORT_NOT_FOLLOWED =
  'implementation not found in the source, so what it reaches is not shown'

/**
 * `[`events`](content-types/events.md) (read (access checked))`, comma separated; a port whose
 * implementation was not found is named with its file and says so.
 */
export const reachedLinks = (collections) =>
  collections
    .map((c) =>
      c.port
        ? `the port ${code(c.port)} in ${fileCell(c.file)} (${PORT_NOT_FOLLOWED})`
        : `[${code(c.collection)}](content-types/${c.collection}.md)${operationsSuffix(c.operations)}`,
    )
    .join(', ')

/**
 * Why a call skips access, in the words of the comment above the function that makes it. The
 * comment describes that function, so one that covers several operations is said once, with them.
 */
export const reasonLines = (collections, who = '') =>
  collections
    .flatMap((c) => {
      const byText = new Map()
      for (const { operation, text } of c.why) {
        byText.set(text, [...(byText.get(text) ?? []), operation])
      }
      return [...byText].map(
        ([text, operations]) =>
          `\n- ${who}${code(c.collection)}, ${[...new Set(operations)].join(' and ')}, from the comment on the function that makes the call: ${cell(text)}`,
      )
    })
    .join('')

export const COUNTED_CALLS_SENTENCE = `The calls counted are ${COUNTED_CALLS.map(code).join(', ')}.`

/** What following a call through a port means (#2016), said the same way on both pages. */
export const PORTS_SENTENCE = `A call on a port (a method or property of a type, such as the flows or the store an area’s entry file binds) is followed to every function in the source that implements it, as TypeScript’s “go to implementation” finds them, tests and fakes left out, and a port with several implementations in the source shows them all. A port whose implementation is not found in the source is named where its collections would be, with “${PORT_NOT_FOLLOWED}”, unless it is an optional member (\`probe?:\`) that no property of that name in an object literal typed as the port, and no assignment to it, gives a value in the source: such a member is left out, as the call then runs nothing there, and so is one given only through an object not typed as the port (\`const hooks: Hooks = raw\`). A store a factory makes is shown with the collections the factory’s own calls in the source give it. A function that is followed counts with all of its code, the functions written inside it included, wherever they run (in a callback, a \`const\`, an object or a function it returns) and however its result is used, and a function passed to a call by name is followed too (not in a call written in an entry file, which only binds it: it is followed where it is called). The one narrowing is on a call through a port, when the store its implementation is written in passes a strict check: an object literal its function only returns (written in the \`return\` or as an arrow’s body, or held by a \`const\` of that function that is only returned), whose every member is a function written there or the name of a function written in that same function, with no getter or setter, spread, computed name or member named \`then\`, and no \`this\` in those functions. Then the functions written in the store for the members the call does not name are left out, and the rest of that function counts, as it runs when the store is made; those members count only where a call on the port names them. Any other store (a member that is a call’s result, a condition, a method borrowed from another object or any other value) counts with all of its code. A function the followed code calls through a parameter (\`keepersFor(req)\`) runs what was passed in for it. When the followed code called the function that has the parameter, the call fixes it: the argument, else the default written for it, else nothing; what entry files pass is never used for it. Only a function reached without a call (through a port’s implementation, say) takes what Payload’s config or an area’s entry file (\`cms.ts\`, \`server.ts\`, \`actions.ts\`) passes when it calls the function that has the parameter. The value is followed as far as it can be read: the functions written in it, a property written out, a shorthand, a rename, a nested pattern, a spread of a \`const\` object, a \`const\` that holds an object or a factory’s call (\`const keepSenders = keepers(flowsFor)\`, followed through the factory), a condition used as a property’s value (both branches), and a parameter of an outer function, through what its own call passed. A value that cannot be read that way (the result of a call, a condition that gives the whole object, a computed name, a rest element, or one nested more than a few calls deep, as when a function calls itself and wraps its parameter) is named as “not followed” in the same way as a port, never guessed and never left out. A function that reaches the followed code in any other way as a value (a list of functions built outside it, say) is not followed.`
