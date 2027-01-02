/** Every tool box of the plugin, off: what a scope's grant is compared with. */
export const NO_TOOLS = {
  submitSuggestion: false,
  reportItem: false,
  setDraftPictures: false,
  findFollowUps: false,
  saveFollowUps: false,
  publishItem: false,
  unpublishItem: false,
  setPictures: false,
  draftRevision: false,
  findReviewQueue: false,
  recordReview: false,
}

const every = { find: true, create: true, update: true, delete: true }

/** Every box ticked: what the plugin's options offer, which a scope can only narrow. */
export const CEILING = {
  events: every,
  posts: every,
  categories: every,
  agentRuns: every,
  'payload-mcp-tool': Object.fromEntries(Object.keys(NO_TOOLS).map((tool) => [tool, true])),
}
