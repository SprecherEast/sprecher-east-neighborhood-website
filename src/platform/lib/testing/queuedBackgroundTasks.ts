import type { BackgroundTasks } from '../backgroundTasks'

/**
 * The background tasks port for use-case tests: work waits in a queue until the test says the
 * answer has gone out (`runAll`), so a test can check what happened before and after it.
 */
export type QueuedBackgroundTasks = BackgroundTasks & {
  /** The names of the work waiting to run, in the order it was handed over. */
  readonly queued: readonly string[]
  /**
   * The names of the work that failed when it ran, in order: noted, never thrown, as the adapter
   * logs a failure and never throws (its own test checks the log).
   */
  readonly failed: readonly string[]
  /** Runs the waiting work in order, each to its end, and any work it hands over in turn. */
  runAll(): Promise<void>
}

/** A queued double of the background tasks port, empty. */
export function queuedBackgroundTasks(): QueuedBackgroundTasks {
  const waiting: Array<{ name: string; work: () => Promise<unknown> }> = []
  const failed: string[] = []
  return {
    run(name, work) {
      waiting.push({ name, work })
    },
    get queued() {
      return waiting.map(({ name }) => name)
    },
    failed,
    async runAll() {
      for (let task = waiting.shift(); task; task = waiting.shift()) {
        try {
          await task.work()
        } catch {
          failed.push(task.name)
        }
      }
    },
  }
}
