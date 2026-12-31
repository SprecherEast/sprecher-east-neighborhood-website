import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import Ajv2020 from 'ajv/dist/2020.js'

/**
 * The agents' contract in `intelligence/schemas/` (#344, #2062), loaded for a test: every schema by
 * its file name, and a validator for a schema or a part of one, so the tools' tests and the
 * intelligence check hold the tools and the prompts to the same contract.
 */

const DIR = path.resolve(__dirname, '../../../../intelligence/schemas')
const BASE = 'https://sprechereast.com/intelligence/schemas/'

export type ContractSchema = { $id: string } & Record<string, unknown>

export function intelligenceSchemas() {
  const ajv = new Ajv2020({ allErrors: true, strict: true })
  const schemas: Record<string, ContractSchema> = {}
  for (const name of readdirSync(DIR).filter((n) => n.endsWith('.schema.json'))) {
    schemas[name] = JSON.parse(readFileSync(path.join(DIR, name), 'utf8')) as ContractSchema
    ajv.addSchema(schemas[name])
  }
  /** The validator of a schema (`review.schema.json`) or of a part (`review.schema.json#/$defs/record`). */
  const validator = (pointer: string) => {
    const check = ajv.getSchema(`${BASE}${pointer}`)
    if (!check) throw new Error(`${pointer} doesn’t compile`)
    return check
  }
  return { schemas, validator }
}
