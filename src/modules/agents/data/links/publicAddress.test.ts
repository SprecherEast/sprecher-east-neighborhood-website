import { describe, expect, it } from 'vitest'

import { isPublicAddress } from './publicAddress'

/* Which resolved addresses the link check may ask (#2042): public unicast only. */

describe('isPublicAddress', () => {
  it('lets public IPv4 and IPv6 unicast through', () => {
    for (const address of ['8.8.8.8', '1.1.1.1', '93.184.215.14', '2606:4700::1111', '2a00:1450::1'])
      expect([address, isPublicAddress(address)]).toEqual([address, true])
  })

  it('refuses loopback, private, carrier-grade NAT, link-local, metadata and reserved IPv4', () => {
    for (const address of [
      '0.0.0.0',
      '127.0.0.1',
      '127.255.255.254',
      '10.0.0.1',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.0.1',
      '100.64.0.1',
      '100.127.255.255',
      '169.254.169.254',
      '192.0.0.1',
      '192.0.2.1',
      '198.18.0.1',
      '224.0.0.1',
      '240.0.0.1',
      '255.255.255.255',
    ])
      expect([address, isPublicAddress(address)]).toEqual([address, false])
  })

  it('refuses every IPv6 form of them, and what is outside global unicast', () => {
    for (const address of [
      '::',
      '::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '::ffff:10.0.0.1',
      '::ffff:8.8.8.8',
      '::127.0.0.1',
      '64:ff9b::a9fe:a9fe',
      'fc00::1',
      'fd00:ec2::254',
      'fe80::1',
      'fe80::1%eth0',
      'fec0::1',
      'ff02::1',
      '2001::1',
      '2001:db8::1',
      '2002:7f00:1::1',
      '3fff::1',
    ])
      expect([address, isPublicAddress(address)]).toEqual([address, false])
  })

  it('refuses what is not an address at all', () => {
    for (const value of ['', 'example.org', '256.1.1.1', '[::1]', '127.0.0.1:80'])
      expect([value, isPublicAddress(value)]).toEqual([value, false])
  })
})
