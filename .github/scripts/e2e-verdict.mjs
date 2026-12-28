/**
 * The result of the browser tests (#2140). They run in parts, one job each (`e2e-flows` in `ci.yml`);
 * the `End-to-end tests` job runs this over the parts' combined result, so one check speaks for all.
 * It passes in two cases only: the tests were due and every part passed, or the gate
 * (`e2e-gate.mjs`) said they aren't due and so none ran. A part that failed, was cancelled, ran out
 * of time or was skipped while due, and a gate that gave no answer, all fail it.
 */
import { pathToFileURL } from 'node:url'

/**
 * @param {{ gate?: string, run?: string, flows?: string }} input the gate job's result, its `run`
 *   answer, and the result GitHub gives the parts together (`success` only when all succeeded)
 * @returns {{ ok: boolean, message: string }}
 */
export function verdict({ gate, run, flows }) {
  const answer = (ok, message) => ({ ok, message })
  if (gate !== 'success' || !['true', 'false'].includes(run)) {
    return answer(false, 'The end-to-end gate gave no answer, so nothing shows the flows work.')
  }
  const ended = flows || 'no result'
  if (run === 'true') {
    return flows === 'success'
      ? answer(true, 'Every part of the browser tests passed.')
      : answer(false, `The browser tests were due and ended as: ${ended}. See the parts' own jobs.`)
  }
  return flows === 'skipped'
    ? answer(true, 'The browser tests are not due for this change (see the end-to-end gate).')
    : answer(false, `The gate said the browser tests are not due, yet they ended as: ${ended}.`)
}

function main(env) {
  const { ok, message } = verdict({
    gate: env.GATE_RESULT,
    run: env.RUN,
    flows: env.FLOWS_RESULT,
  })
  console.log(ok ? message : `::error::${message}`)
  if (!ok) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.env)
