/*
 * The Background tasks port (decision 0026 §3.2, item 8, #1835): work a use case hands off to run
 * once its answer has gone out, such as a note to an account's address, so the answer takes no
 * longer for it and its timing says nothing about the work. A use case takes the port as an
 * argument and knows no framework; the Next.js adapter in Platform services
 * (`src/platform/service/next/nextBackgroundTasks.ts`) runs the work with Next's `after()`, and tests
 * use the queued double (`testing/queuedBackgroundTasks.ts`). Pure.
 */

/** The port: work to run after the answer. */
export type BackgroundTasks = {
  /**
   * Runs `work` once the answer has gone out. `name` says what the work is in a few plain words
   * (`Passkey added note`): a failure is logged under it, without personal data, and never
   * reaches the caller.
   */
  run(name: string, work: () => Promise<unknown>): void
}
