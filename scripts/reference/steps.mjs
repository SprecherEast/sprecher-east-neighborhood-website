/**
 * Remembers which step the reference generator is in, so a failure says where it died (#1638).
 *
 * An import that never settles ends the process silently: Node exits with status 13 and prints
 * nothing, and the exit handlers see status 0. A step still open at exit is therefore the failure
 * signal, whatever the status says. The message is permanent: it is what the build log shows.
 */
export function createSteps({ process, write = (line) => console.error(line) }) {
  let current = null

  process.on('exit', (status) => {
    if (current === null) return
    const how =
      status === 0
        ? 'the step never finished: an import or a promise it waits for never settled, so Node ended the run (status 13)'
        : `the run failed with status ${status}`
    write(`The reference generator stopped in the step "${current}": ${how}.`)
  })

  return {
    /** Starts a step; the one before it is finished. */
    begin(name) {
      current = name
    },
    /** Ends the last step, once the generator has done everything it set out to do. */
    finish() {
      current = null
    },
  }
}
