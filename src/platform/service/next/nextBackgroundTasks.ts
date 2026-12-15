import 'server-only'

import { after } from 'next/server'

import type { BackgroundTasks } from '@/platform/lib'

import { runUseCase } from '../runUseCase'

/**
 * The Next.js adapter of the Background tasks port (decision 0026 §3.2, item 8, #1835): Next's
 * `after()` runs the work once the response is sent, through `runUseCase`, so a failure is logged
 * under the task's name with only the error's class, and never thrown. Bound by the entry files of
 * the areas whose use cases send work after the answer (Accounts' `server.ts` and `actions.ts`).
 */
export const nextBackgroundTasks: BackgroundTasks = {
  run(name, work) {
    after(() => runUseCase(name, work, undefined))
  },
}
