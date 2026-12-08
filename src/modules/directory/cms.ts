// Payload entry: the FAQ, resources and team-member collections for payload.config.ts. Nothing
// here may be server-only, because the Payload CLI (migrations, seed) loads it outside Next.js.
export { createFaq } from './cms/faq'
export { createResources } from './cms/resources'
export { TeamMembers } from './cms/teamMembers'
