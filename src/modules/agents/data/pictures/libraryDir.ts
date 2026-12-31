import path from 'node:path'

/**
 * Where the approved picture library lives (#1671): in the repository, which the release on the
 * server holds whole and runs from. On its own so a test can point it at a fixture library.
 */
export const libraryDir = () => path.join(process.cwd(), 'src', 'modules', 'agents', 'pictures')
