import type { PayloadRequest } from 'payload'

/** The collections a redirect may point at: what the redirects plugin is given. */
const COLLECTIONS = ['pages', 'posts', 'events'] as const
const isCollection = (value: string): value is (typeof COLLECTIONS)[number] =>
  (COLLECTIONS as readonly string[]).includes(value)

/** A redirect that starts at an address, and the item it points at, if it is one. */
export type RedirectRecord = {
  id: number
  target: { kind: string; id: number } | null
}

/**
 * The redirects collection (the redirects plugin's), read and written in the request of the save
 * that needs it, so a failed save leaves no redirect behind. A redirect to an item points at the
 * item itself (the plugin's reference type), not at an address.
 */
export function redirectRecords(req: PayloadRequest) {
  const { payload } = req
  const as = { overrideAccess: true, req } as const

  async function startingAt(from: string): Promise<RedirectRecord[]> {
    const { docs } = await payload.find({
      collection: 'redirects',
      where: { from: { equals: from } },
      depth: 0,
      limit: 0,
      pagination: false,
      ...as,
    })
    return docs.map(({ id, to }) => {
      const reference = to?.reference
      const value = reference?.value
      const target =
        reference && value !== undefined
          ? { kind: reference.relationTo, id: typeof value === 'number' ? value : value.id }
          : null
      return { id, target }
    })
  }

  return {
    startingAt,

    async remove(id: number): Promise<void> {
      await payload.delete({ collection: 'redirects', id, ...as })
    },

    /** Makes `from` lead to the item: a new redirect, or the existing one pointed at it. */
    async sendTo(from: string, { kind, id }: { kind: string; id: number }): Promise<void> {
      if (!isCollection(kind)) throw new Error(`A redirect cannot point at ${kind}.`)
      const data = {
        from,
        to: { type: 'reference' as const, reference: { relationTo: kind, value: id }, url: null },
      }
      const [known] = await startingAt(from)
      if (known) await payload.update({ collection: 'redirects', id: known.id, data, ...as })
      else await payload.create({ collection: 'redirects', data, ...as })
    },
  }
}
