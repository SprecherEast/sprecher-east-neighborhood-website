// Payload entry: the form block, the form-builder plugin's options, the step that marks
// messages confirmed (#183), and the retention task and keeper (#274), for payload.config.ts.
// It is Payload's composition root, as server.ts is Next.js's (decision 0026 §1.4, the owner's
// decision of 2026-12-12 on #1809): it binds the hooks to the core through the area's adapter, so
// a hook knows only the port. Nothing it loads may be server-only, because the Payload command
// line (migrations, seed) loads it outside Next.js.
import { createFormBuilderOptions as formBuilderOptions } from './cms/formBuilder'
import { contactAdapter } from './data/adapter'

export { FormBlock } from './cms/formBlock'
export { contactRetentionTask, keepSendersWithMessages } from './cms/retention'
export { markSubmissionsConfirmed } from './cms/senderEmail'

/** The form-builder plugin's options, with the hooks bound to this area's adapter. */
export const createFormBuilderOptions = (
  bindings: Omit<Parameters<typeof formBuilderOptions>[0], 'flowsFor'>,
) => formBuilderOptions({ ...bindings, flowsFor: contactAdapter.flowsFor })
