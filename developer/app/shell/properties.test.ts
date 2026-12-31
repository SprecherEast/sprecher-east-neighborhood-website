import { describe, expect, it } from 'vitest'

import { propertiesOf, type IndexProperty } from './properties'

const prop = (over: Partial<IndexProperty>): IndexProperty => ({
  name: 'size',
  type: 'string',
  optional: true,
  doc: '',
  variant: false,
  options: null,
  ...over,
})
const one = (over: Partial<IndexProperty>) => propertiesOf([prop(over)])[0]

describe('what can be set on a component', () => {
  it('names the options of a variant, a yes or no among them', () => {
    expect(one({ variant: true, options: [false, true, 'mobile'] })).toMatchObject({
      variant: true,
      options: ['false', 'true', 'mobile'],
    })
  })

  it('reads the options of a type that is a few words or numbers', () => {
    expect(one({ type: '"start" | "end"' }).options).toEqual(['start', 'end'])
    expect(one({ type: '1 | 2' }).options).toEqual(['1', '2'])
    expect(one({ type: 'string | "end"' }).options).toEqual([])
  })

  it.each([
    ['string', 'text'],
    ['number', 'number'],
    ['boolean', 'yes or no'],
    ['React.ReactNode', 'content'],
    ['(open: boolean) => void', 'function'],
    ['readonly TabsItem[]', 'list'],
    ['ImageRef', 'data'],
  ])('says in a word what %s takes', (type, kind) => {
    expect(one({ type }).kind).toBe(kind)
  })

  it('says what it controls in one line, without issue numbers', () => {
    expect(one({ doc: 'Opens in a new tab (#12). It says so too.' }).description).toBe(
      'Opens in a new tab.',
    )
  })

  it('marks what must be given, and leaves out the class every component takes', () => {
    const [label, ...others] = propertiesOf([
      prop({ name: 'label', optional: false }),
      prop({ name: 'className' }),
    ])
    expect(label.required).toBe(true)
    expect(others).toEqual([])
  })
})
