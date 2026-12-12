import 'server-only'

import type { RoadmapAdapter } from '../domain/ports'
import { fetchRawPlan } from './github'

/*
 * The GitHub adapter, as the composition root binds it (decision 0026 §1.4 and §3.2, rule L12):
 * the one data/ file `server.ts` may import, exporting one value of the port's `RoadmapAdapter`
 * type and nothing else (lint and the scan hold it to that).
 */
export const roadmapAdapter: RoadmapAdapter = {
  plan: { read: fetchRawPlan },
}
