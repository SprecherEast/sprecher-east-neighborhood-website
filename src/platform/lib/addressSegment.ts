/**
 * The characters Payload's own slug formatting keeps (letters, digits, `_` and `-`), and nothing
 * else: no slash, backslash, dot, space, `?` or `#`.
 */
const ADDRESS_SEGMENT = /^[\w-]+$/

/**
 * Whether `value` is a single safe part of an address, as every slug must be (#838): it can't
 * climb out of its path or turn the address into one on another site, such as `//x`.
 */
export const isAddressSegment = (value: unknown): value is string =>
  typeof value === 'string' && ADDRESS_SEGMENT.test(value)
