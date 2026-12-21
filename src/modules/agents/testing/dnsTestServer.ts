import { createSocket } from 'node:dgram'

/**
 * A DNS server of the link check's tests' own on 127.0.0.1 (#2042), so the check's real resolver
 * (c-ares) is tested on the wire: each name answers its IPv4 (A) and IPv6 (AAAA) records, no
 * record of a family, no such name, a server failure, or nothing at all. Every question is
 * recorded in `asked` as the name and the family.
 */

/** One family's answer: its addresses, no such name, a server failure, or no reply at all. */
type FamilyAnswer = readonly string[] | 'nxdomain' | 'servfail' | 'silent'

/** The test's names: a family left out has no record (NODATA); a name left out does not exist. */
export type DnsZone = Readonly<Record<string, { 4?: FamilyAnswer; 6?: FamilyAnswer }>>

const RECORD_TYPE = { 4: 1, 6: 28 } as const
const RCODE = { nxdomain: 3, servfail: 2 } as const
const HEADER_BYTES = 12

/** The question's name, record type and where it ends. */
function question(query: Buffer) {
  const labels: string[] = []
  let at = HEADER_BYTES
  while (query[at] !== 0) {
    labels.push(query.toString('ascii', at + 1, at + 1 + query[at]))
    at += query[at] + 1
  }
  return { name: labels.join('.').toLowerCase(), type: query.readUInt16BE(at + 1), end: at + 5 }
}

function v4Bytes(address: string): Buffer {
  return Buffer.from(address.split('.').map(Number))
}

function v6Bytes(address: string): Buffer {
  const groups = (part: string | undefined) => (part ? part.split(':') : [])
  const [head, tail] = address.split('::')
  const given = groups(head).length + groups(tail).length
  const all =
    tail === undefined
      ? groups(head)
      : [...groups(head), ...Array<string>(8 - given).fill('0'), ...groups(tail)]
  return Buffer.from(all.flatMap((group) => [parseInt(group, 16) >> 8, parseInt(group, 16) & 255]))
}

/** One answer record: a pointer to the question's name, the type, class IN, a TTL and the address. */
function record(family: 4 | 6, address: string): Buffer {
  const data = family === 4 ? v4Bytes(address) : v6Bytes(address)
  const fixed = Buffer.alloc(12)
  fixed.writeUInt16BE(0xc00c, 0)
  fixed.writeUInt16BE(RECORD_TYPE[family], 2)
  fixed.writeUInt16BE(1, 4)
  fixed.writeUInt32BE(60, 6)
  fixed.writeUInt16BE(data.length, 10)
  return Buffer.concat([fixed, data])
}

function reply(query: Buffer, end: number, family: 4 | 6, answer: FamilyAnswer): Buffer {
  const addresses = typeof answer === 'string' ? [] : answer
  const rcode = answer === 'nxdomain' || answer === 'servfail' ? RCODE[answer] : 0
  const header = Buffer.alloc(HEADER_BYTES)
  query.copy(header, 0, 0, 2)
  // A response to a recursive query, recursion available
  header.writeUInt16BE(0x8180 | rcode, 2)
  header.writeUInt16BE(1, 4)
  header.writeUInt16BE(addresses.length, 6)
  const records = addresses.map((address) => record(family, address))
  return Buffer.concat([header, query.subarray(HEADER_BYTES, end), ...records])
}

/** Starts the server; `servers` is what a resolver's `setServers` takes, `close` stops it. */
export async function startDnsTestServer(zone: DnsZone) {
  const socket = createSocket('udp4')
  const asked: string[] = []
  socket.on('message', (query, from) => {
    const { name, type, end } = question(query)
    const family = type === RECORD_TYPE[6] ? 6 : 4
    asked.push(`${name} ${family}`)
    const entry = zone[name]
    const answer: FamilyAnswer = entry ? (entry[family] ?? []) : 'nxdomain'
    if (answer === 'silent') return
    socket.send(reply(query, end, family, answer), from.port, from.address)
  })
  await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve))
  const { port } = socket.address()
  return {
    servers: [`127.0.0.1:${port}`],
    asked,
    close: () => new Promise<void>((resolve) => socket.close(() => resolve())),
  }
}
