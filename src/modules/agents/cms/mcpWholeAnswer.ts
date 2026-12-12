import { definePlugin, type Endpoint, type PayloadHandler } from 'payload'

/*
 * `/api/mcp` answers only once the call has finished (#1853). The MCP plugin's handler
 * (`mcp-handler`, stateless streamable HTTP) hands back its answer as soon as the headers are
 * written, and runs the tool inside the answer's stream afterwards. Next applies the page refreshes
 * a route handler asked for once, when the handler hands back its answer, so a refresh a tool's
 * save asked for after that was dropped and the live page kept the old text. Neither the plugin
 * nor `mcp-handler` has an option to answer as plain JSON, so this waits for the whole answer, a
 * single tool result in stateless mode, and hands it back complete.
 */

const MCP_PATH = '/mcp'

// Payload runs plugins by `order`; the MCP plugin declares 10, and this must run after it
const AFTER_MCP_PLUGIN = 20

/** The handler, answering only once its whole body has been written. */
export const answerWhenDone =
  (handler: PayloadHandler): PayloadHandler =>
  async (req) => {
    const answer = await handler(req)
    const body = await answer.arrayBuffer()
    return new Response(body.byteLength > 0 ? body : null, {
      status: answer.status,
      statusText: answer.statusText,
      headers: answer.headers,
    })
  }

const isMcpCall = (endpoint: Endpoint) => endpoint.path === MCP_PATH && endpoint.method === 'post'

/** A plugin, run after the MCP plugin, that makes its POST endpoint answer when done. */
export const mcpAnswersWhenDone = definePlugin({
  slug: 'sprecher-east/mcp-answers-when-done',
  order: AFTER_MCP_PLUGIN,
  plugin: ({ config }) => ({
    ...config,
    endpoints: (config.endpoints ?? []).map((endpoint) =>
      isMcpCall(endpoint) ? { ...endpoint, handler: answerWhenDone(endpoint.handler) } : endpoint,
    ),
  }),
})
