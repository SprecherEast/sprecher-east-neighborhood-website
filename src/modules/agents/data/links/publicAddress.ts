import { BlockList, isIP } from 'node:net'

/*
 * Which resolved addresses the link check may ask (#2042): public unicast only, so a link written
 * by an agent can never reach the server itself, its private network or a cloud metadata address.
 * Node's own `BlockList` does the matching. IPv4 is public unless it falls in a range below; IPv6
 * is public only inside global unicast (2000::/3), which already leaves out loopback, the
 * unspecified address, IPv4-mapped and -compatible forms, NAT64, unique-local (fc00::/7),
 * link-local (fe80::/10) and multicast (ff00::/8), and then not in a range below. No `server-only`
 * guard: the link check loads it for the publisher's job, which `cms.ts` binds (#1976).
 */

/** IPv4 ranges that are not public (the IANA special-purpose registry, RFC 6890 and after). */
const NOT_PUBLIC_V4: ReadonlyArray<readonly [string, number]> = [
  ['0.0.0.0', 8], // "this network", the unspecified address
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata (169.254.169.254)
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // 6to4 relay
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, broadcast
]

/** IPv6 ranges inside global unicast that are not public, or carry an IPv4 address inside. */
const NOT_PUBLIC_V6: ReadonlyArray<readonly [string, number]> = [
  ['2001::', 23], // IETF protocol assignments, Teredo (2001::/32) among them
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4, an IPv4 address inside
  ['3fff::', 20], // documentation
]

const GLOBAL_UNICAST = new BlockList()
GLOBAL_UNICAST.addSubnet('2000::', 3, 'ipv6')

const NOT_PUBLIC = new BlockList()
for (const [network, prefix] of NOT_PUBLIC_V4) NOT_PUBLIC.addSubnet(network, prefix, 'ipv4')
for (const [network, prefix] of NOT_PUBLIC_V6) NOT_PUBLIC.addSubnet(network, prefix, 'ipv6')

/** True only for a public unicast IP address; anything else, a name or a malformed one included, is false. */
export function isPublicAddress(address: string): boolean {
  try {
    switch (isIP(address)) {
      case 4:
        return !NOT_PUBLIC.check(address, 'ipv4')
      case 6:
        return GLOBAL_UNICAST.check(address, 'ipv6') && !NOT_PUBLIC.check(address, 'ipv6')
      default:
        return false
    }
  } catch {
    return false
  }
}
