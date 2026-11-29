import { BlockList, isIP } from 'net'

/**
 * Every range a server-side fetch must never reach: loopback, private, link-local, shared carrier
 * space, documentation and benchmark nets, multicast, reserved, and the IPv6 forms that carry an
 * IPv4 address inside them (NAT64, 6to4, Teredo). Anything outside these is the public internet.
 */
const BLOCKED: [string, number, 'ipv4' | 'ipv6'][] = [
  ['0.0.0.0', 8, 'ipv4'],
  ['10.0.0.0', 8, 'ipv4'],
  ['100.64.0.0', 10, 'ipv4'],
  ['127.0.0.0', 8, 'ipv4'],
  ['169.254.0.0', 16, 'ipv4'],
  ['172.16.0.0', 12, 'ipv4'],
  ['192.0.0.0', 24, 'ipv4'],
  ['192.0.2.0', 24, 'ipv4'],
  ['192.88.99.0', 24, 'ipv4'],
  ['192.168.0.0', 16, 'ipv4'],
  ['198.18.0.0', 15, 'ipv4'],
  ['198.51.100.0', 24, 'ipv4'],
  ['203.0.113.0', 24, 'ipv4'],
  ['224.0.0.0', 4, 'ipv4'],
  ['240.0.0.0', 4, 'ipv4'],
  ['::', 128, 'ipv6'],
  ['::1', 128, 'ipv6'],
  ['64:ff9b::', 96, 'ipv6'],
  ['64:ff9b:1::', 48, 'ipv6'],
  ['100::', 64, 'ipv6'],
  ['2001::', 23, 'ipv6'],
  ['2001:db8::', 32, 'ipv6'],
  ['2002::', 16, 'ipv6'],
  ['fc00::', 7, 'ipv6'],
  ['fe80::', 10, 'ipv6'],
  ['ff00::', 8, 'ipv6'],
]

// No ::ffff:0:0/96 entry: BlockList matches IPv4 addresses against it, which would block every
// one of them. IPv4-mapped addresses are turned back into IPv4 below and judged by the IPv4 rules.
const blockList = new BlockList()
for (const [network, prefix, family] of BLOCKED) blockList.addSubnet(network, prefix, family)

const MAPPED_IPV4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i

/**
 * Whether an IP address is on the public internet, and so safe to fetch from.
 *
 * Anything that is not a valid address is refused rather than guessed at. An IPv4 address written
 * as IPv6 (`::ffff:10.0.0.1`) is judged as the IPv4 address it is.
 */
export function isPublicAddress(address: string): boolean {
  const bare = address.replace(/^\[|\]$/g, '').split('%')[0]
  const mapped = MAPPED_IPV4.exec(bare)?.[1]
  const candidate = mapped ?? bare
  const family = isIP(candidate)
  if (family === 0) return false
  return !blockList.check(candidate, family === 4 ? 'ipv4' : 'ipv6')
}
