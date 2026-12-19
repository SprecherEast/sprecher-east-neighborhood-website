import { inNextRequest, readSetCookie } from './testing/nextRequestScope'

import {
  describeWebRequestContract,
  type WebRequestHarness,
} from '@/platform/lib/testing/webRequestContract'

import { nextWebRequest } from './nextWebRequest'

/** The Next.js adapter against the Web request port's contract, in a real Next.js request scope. */
const harness: WebRequestHarness = {
  async answer(sent, call) {
    const { result, setCookie } = await inNextRequest(sent, () => call(nextWebRequest))
    return { result, setCookies: setCookie.map(readSetCookie) }
  },
}

describeWebRequestContract('Next.js', async () => harness)
