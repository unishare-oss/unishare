import { isPublicAddress } from './address-policy'

describe('isPublicAddress', () => {
  it.each([
    ['a public IPv4 address', '93.184.216.34'],
    ['another public IPv4 address', '8.8.8.8'],
    ['a public IPv6 address', '2606:4700:4700::1111'],
    ['a public IPv6 address in brackets', '[2606:4700:4700::1111]'],
    ['an IPv4-mapped public address', '::ffff:8.8.8.8'],
  ])('allows %s', (_name, address) => {
    expect(isPublicAddress(address)).toBe(true)
  })

  it.each([
    ['this-network', '0.0.0.0'],
    ['private 10/8', '10.1.2.3'],
    ['shared carrier space', '100.64.0.1'],
    ['loopback', '127.0.0.1'],
    ['loopback elsewhere in 127/8', '127.5.6.7'],
    ['link-local and cloud metadata', '169.254.169.254'],
    ['private 172.16/12', '172.20.0.1'],
    ['IETF protocol space', '192.0.0.8'],
    ['documentation', '192.0.2.10'],
    ['private 192.168/16', '192.168.1.1'],
    ['benchmarking', '198.18.0.1'],
    ['multicast', '224.0.0.1'],
    ['reserved', '240.0.0.1'],
    ['broadcast', '255.255.255.255'],
    ['IPv6 unspecified', '::'],
    ['IPv6 loopback', '::1'],
    ['IPv6 loopback in brackets', '[::1]'],
    ['IPv4-mapped private', '::ffff:10.0.0.1'],
    ['IPv4-mapped loopback', '::ffff:127.0.0.1'],
    ['IPv4-mapped metadata', '::ffff:169.254.169.254'],
    ['IPv4-mapped private in hex', '::ffff:a00:1'],
    ['IPv4-mapped loopback in hex', '::ffff:7f00:1'],
    ['NAT64 of a private address', '64:ff9b::a00:1'],
    ['6to4', '2002:a00:1::1'],
    ['Teredo', '2001::1'],
    ['IPv6 documentation', '2001:db8::1'],
    ['IPv6 unique local fc00', 'fc00::1'],
    ['IPv6 unique local fd00', 'fd12:3456::1'],
    ['IPv6 link-local', 'fe80::1'],
    ['IPv6 link-local with a zone', 'fe80::1%eth0'],
    ['IPv6 multicast', 'ff02::1'],
  ])('refuses %s', (_name, address) => {
    expect(isPublicAddress(address)).toBe(false)
  })

  it.each([
    ['a hostname', 'example.com'],
    ['nothing', ''],
    ['a malformed address', '999.1.1.1'],
  ])('refuses %s, which is not an address at all', (_name, address) => {
    expect(isPublicAddress(address)).toBe(false)
  })
})
