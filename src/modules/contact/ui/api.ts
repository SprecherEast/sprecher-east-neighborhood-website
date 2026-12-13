import { getClientSideURL } from '@/platform/lib/getURL'

import { HUMAN_CHECK_TOKEN_HEADER } from '@/platform/lib/humanCheck'

import type { ContactSubmission } from '../domain/form'

/**
 * Sends a submission to the form builder's REST endpoint, where the safeguards run, in the shape
 * that endpoint reads. The body holds only the form's own fields; the robot-check token, when
 * there is one, goes in its header.
 * Resolves with the response whatever its status; rejects only when no answer came back.
 */
export function postFormSubmission(
  submission: ContactSubmission,
  token: string | null,
): Promise<Response> {
  return fetch(`${getClientSideURL()}/api/form-submissions`, {
    body: JSON.stringify({ form: submission.formId, submissionData: submission.values }),
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { [HUMAN_CHECK_TOKEN_HEADER]: token } : {}),
    },
    method: 'POST',
  })
}
