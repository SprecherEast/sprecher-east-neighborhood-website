/**
 * The AI agent tools reference (#1461, decision 0019 §4): each tool the MCP endpoint offers, read
 * from the plugin options in the agents module. The plugin makes one tool per enabled operation
 * of each content type, named as it names them (`findEvents`); the site adds its own tools, whose
 * input is read from their schema. Pure functions: the generator passes in the options, a function
 * that finds the file a function was written in, the access functions of each content type, a
 * schema converter and a function that lists the collections a file reaches.
 */
import { noFiles } from '../content-types/callbacks.mjs'
import { functionLabel } from '../content-types/functions.mjs'
import { cell, code, fileCell, generatedNotice, table } from '../content-types/render.mjs'
import { describeInput } from './inputSchema.mjs'
import {
  COUNTED_CALLS_SENTENCE,
  PORTS_SENTENCE,
  reachedLinks,
  reasonLines,
} from './collectionCells.mjs'

const COLLECTION_OPERATIONS = ['find', 'create', 'update', 'delete']
const GLOBAL_OPERATIONS = ['find', 'update']
const ACCESS_FOR = { find: 'read', create: 'create', update: 'update', delete: 'delete' }

/** The plugin's own rule for a tool name: the operation, then the slug in camel case, first letter up. */
const camelCase = (text) => text.replace(/[-_\s]+(.)?/g, (_, chr) => (chr ? chr.toUpperCase() : ''))
export const toolName = (operation, slug) => {
  const name = camelCase(slug)
  return `${operation}${name.charAt(0).toUpperCase()}${name.slice(1)}`
}

const isOn = (enabled, operation) =>
  enabled === true || (typeof enabled === 'object' && enabled?.[operation] === true)

function collectionTools(entries, operations, access) {
  return Object.keys(entries)
    .sort()
    .flatMap((slug) =>
      operations
        .filter((operation) => isOn(entries[slug].enabled, operation))
        .map((operation) => {
          const fn = access.get(slug)?.find((a) => a.operation === ACCESS_FOR[operation])
          return {
            name: toolName(operation, slug),
            operation,
            target: slug,
            description: entries[slug].description ?? '',
            access: fn ? { name: fn.name, file: fn.file } : null,
          }
        }),
    )
}

/** Everything the page says, as data. */
export function describeMcp(
  options,
  { locate = noFiles, access = new Map(), schemaOf, checksOf = () => ({}), calls = () => [] },
) {
  const authName = options.overrideAuth ? functionLabel(options.overrideAuth, 'auth').name : ''
  return {
    server: options.mcp?.serverOptions?.serverInfo?.name ?? '',
    auth: options.overrideAuth
      ? { name: authName, file: locate(options.overrideAuth) }
      : { name: 'the plugin’s own key check', file: '@payloadcms/plugin-mcp' },
    collectionTools: [
      ...collectionTools(options.collections ?? {}, COLLECTION_OPERATIONS, access),
      ...collectionTools(options.globals ?? {}, GLOBAL_OPERATIONS, access),
    ],
    customTools: (options.mcp?.tools ?? []).map((tool) => {
      const file = locate(tool.handler)
      return {
        name: tool.name,
        description: tool.description,
        file,
        input: describeInput(schemaOf(tool.parameters), checksOf(tool.parameters)),
        collections: file.startsWith('src/') ? calls(file, tool.name) : [],
      }
    }),
  }
}

/** Content type slug to the names of the tools that reach it, plugin tools first. */
export function toolNamesByCollection(mcp) {
  const found = new Map()
  const add = (slug, name) => found.set(slug, [...(found.get(slug) ?? []), name])
  for (const tool of mcp.collectionTools) add(tool.target, tool.name)
  for (const tool of mcp.customTools) {
    for (const { collection } of tool.collections) if (collection) add(collection, tool.name)
  }
  return new Map([...found].map(([slug, names]) => [slug, [...new Set(names)].sort()]))
}

export function renderMcp(mcp) {
  const plugin = table(
    ['Tool', 'Content type', 'Operation', 'Access function behind it', 'Description'],
    mcp.collectionTools.map((tool) => [
      code(tool.name),
      `[${code(tool.target)}](content-types/${tool.target}.md)`,
      tool.operation,
      tool.access
        ? `${code(tool.access.name)} in ${fileCell(tool.access.file)}`
        : 'Payload’s default',
      cell(tool.description),
    ]),
  )
  const custom = mcp.customTools.map((tool) =>
    [
      `### ${code(tool.name)}`,
      '',
      cell(tool.description),
      '',
      `Written in ${fileCell(tool.file)}.`,
      tool.collections.length > 0
        ? `\nReaches: ${reachedLinks(tool.collections)}.${reasonLines(tool.collections)}`
        : '',
      '',
      table(
        ['Input', 'Type', 'Required', 'Notes'],
        tool.input.map((field) => [
          code(field.name),
          cell(field.type),
          field.required,
          cell(field.note),
        ]),
      ),
      '',
    ].join('\n'),
  )
  return [
    '# AI agent tools (MCP)',
    '',
    generatedNotice('the MCP plugin options in the agents module and the loaded Payload config'),
    '',
    `AI agents connect to ${code(mcp.server)} at the MCP endpoint (see [endpoints.md](endpoints.md)). Each request carries an API key that acts as an agent account; the key is checked by ${code(mcp.auth.name)} in ${fileCell(mcp.auth.file)}. For the tools the plugin makes, the content type’s access functions decide what a tool may do, and a key’s settings in Admin can only narrow that. The site’s own tools call Payload’s Local API themselves, which skips access unless a call says \`overrideAccess: false\`: each collection a tool reaches is marked “access checked”, “access bypassed” or “access depends on a value”, with the reason where the code gives one. “Reaches” is found by following the tool’s handler through the functions it calls in the source. ${PORTS_SENTENCE} The hooks a write sets off are not followed either, and they can write other collections (the search index, for example): each content type’s hooks are on its own page under Hooks. A collection passed to a shared helper is shown with what the helper does to it where its code shows that, otherwise as “operation not shown”. ${COUNTED_CALLS_SENTENCE}`,
    '',
    '## Tools the plugin makes for content types',
    '',
    'The input of these tools (the plugin’s standard parameters for finding, creating and updating) is defined by the plugin and is not shown here; see [the plugin’s documentation](https://payloadcms.com/docs/plugins/mcp).',
    '',
    plugin,
    '',
    '## Tools the site adds',
    '',
    'Each field’s notes list every limit the JSON schema holds, the message of each custom check (`.refine`) written on the field, such as “each item once”, and a check that changes the value, such as `.trim()` (the note says whether it runs before the limits are counted or after). Not listed: the rules across fields, which the whole-input schema of each tool (`submitSuggestionInput` and `reportItemInput`, in `src/modules/agents/cms/tools/schemas.ts`) checks when the handler parses the input, and some of them are in no field description; `.strict()`, which refuses any field not listed here; and a check inside a union or a record, which is not read. A check on a field of an object (`evidence`, say) is written on that field of the tool with the name of the inner field in front.',
    '',
    ...custom,
  ].join('\n')
}
