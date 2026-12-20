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
export const PORTS_SENTENCE = `A call on a port (a method or property of a type, such as the flows or the store an area’s entry file binds) is followed to every function in the source that implements it, as TypeScript’s “go to implementation” finds them, tests and fakes left out: only the methods the code calls are followed, not everything the port offers, and a port with several implementations in the source shows them all. A port whose implementation is not found in the source is named where its collections would be, with “${PORT_NOT_FOLLOWED}”. A store a factory makes is shown with the collections the factory’s own calls in the source give it. A function written inside another is followed where it is called or passed to a call, not where it is written. One a factory returns, written in its \`return\` or named there (a \`const\` or a function declaration), is followed where the factory’s result is called, at once or through the \`const\` that holds it, also when the factory is a port’s member; one an object it returns holds (\`{ run: helper }\`) is followed where that property is called. A function returned any other way (in a list, or picked by a condition) or handed over as a plain value (a parameter or a list of functions, not a member of a port’s type) is not followed.`
