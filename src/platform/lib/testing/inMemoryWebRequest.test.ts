import { inMemoryWebRequest, type SetCookie } from './inMemoryWebRequest'
import { describeWebRequestContract, type WebRequestHarness } from './webRequestContract'

/** The cookie jar against the Web request port's contract: a new browser for each request. */
const harness: WebRequestHarness = {
  async answer(sent, call) {
    const web = inMemoryWebRequest(sent.headers)
    for (const [name, value] of Object.entries(sent.cookies ?? {}))
      web.jar.set(name, { name, value })
    const result = await call(web)
    // One per cookie, the last the answer set, as a response sends them
    const setCookies = [
      ...new Map(web.answered.map((c): [string, SetCookie] => [c.name, c])).values(),
    ]
    return { result, setCookies }
  },
}

describeWebRequestContract('the cookie jar', async () => harness)
