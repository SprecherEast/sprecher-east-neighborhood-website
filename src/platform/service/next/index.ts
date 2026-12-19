// The framework adapters of Platform services: the ports' Next.js and React implementations, which
// only an area's entry files (`server.ts`, `actions.ts`) bind. Lint refuses this entry in `domain/`
// and `application/` (L3, #1837), so a use case takes the port and never the framework. Server-only.
export { nextBackgroundTasks } from './nextBackgroundTasks'
export { oncePerRequest, oncePerRequestByValue } from './requestMemo'
export { nextWebRequest } from './nextWebRequest'
