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
export const PORTS_SENTENCE = `A call on a port (a method or property of a type, such as the flows or the store an area’s entry file binds) is followed to every function in the source that implements it, as TypeScript’s “go to implementation” finds them, tests and fakes left out, and a port with several implementations in the source shows them all. A port whose implementation is not found in the source is named where its collections would be, with “${PORT_NOT_FOLLOWED}”, unless it is an optional member (\`probe?:\`) that no property of that name in an object literal typed as the port, and no assignment to it, gives a value in the source: such a member is left out, as the call then runs nothing there, and so is one given only through an object not typed as the port (\`const hooks: Hooks = raw\`). A store a factory makes is shown with the collections the factory’s own calls in the source give it. A function that is followed counts with all of its code, the functions written inside it included, wherever they run (in a callback, a \`const\`, an object or a function it returns), and a function passed to a call by name is followed too. The one narrowing is for a self-contained store: an object literal that is only returned (or held by a \`const\` that is only returned), whose members all have names of their own and never say \`this\`, so no member can copy, look up, bind or hand on another. Where a call’s result is used only by calling its methods directly (\`make(req).run()\`, or a \`const\`, not \`let\` or \`var\`, whose every use in the same function is such a call) and the called function returns such a store, the members it never calls are left out, and the ones it calls count with the function’s own arguments and locals. A port member’s implementation counts alone only when the store it is written in is self-contained; otherwise all of that store’s code counts. Any other use of the result (passed to a function, copied, taken apart, looked up by key, bound or returned) counts all of the called function’s code. A function that reaches the followed code only as a value (a parameter, or a list of functions built outside it), not as a member of a port’s type, is not followed.`
