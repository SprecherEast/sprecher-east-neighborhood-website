// The one way a server call that must not throw runs: it catches, logs without personal data, and
// is where timing or request IDs plug in later (#521). Framework-free, so a use case may import it;
// the framework adapters an entry file binds are in `./next` (L3, #1837). Server-only.
export { logServerFailure } from './logServerFailure'
export { runAction, runUseCase } from './runUseCase'
