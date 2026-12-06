import { describe, expect, it } from 'vitest'
import { AsyncMMDBReader } from '../mmdb'

// A one-node IPv4 search tree. The left half points to the string "city",
// and the right half is the MMDB empty-record sentinel.
function source() {
  const string = (value: string) => [
    0x40 + value.length,
    ...new TextEncoder().encode(value),
  ]
  const bytes = Uint8Array.from([
    0,
    0,
    17,
    0,
    0,
    1,
    ...new Uint8Array(16),
    ...string('city'),
    171,
    205,
    239,
    ...new TextEncoder().encode('MaxMind.com'),
    0b11100100,
    ...string('node_count'),
    0b10100001,
    1,
    ...string('record_size'),
    0b10100001,
    24,
    ...string('ip_version'),
    0b10100001,
    4,
    ...string('database_type'),
    ...string('DBIP-City-Lite'),
  ])
  return {
    size: bytes.length,
    read: async (offset: number, length: number) =>
      bytes.slice(offset, offset + length),
  }
}

describe('local MMDB reader', () => {
  it('reads IPv4 records and empty branches without loading the whole database into memory', async () => {
    const reader = await AsyncMMDBReader.open<string>(source())
    expect(await reader.get('8.8.8.8')).toBe('city')
    expect(await reader.get('200.0.0.1')).toBeNull()
  })

  it('does not interpret IPv6 addresses as IPv4 prefixes in an IPv4 database', async () => {
    const reader = await AsyncMMDBReader.open<string>(source())
    expect(await reader.get('2001:db8::1')).toBeNull()
  })

  it('rejects a cache missing its MMDB metadata marker', async () => {
    await expect(
      AsyncMMDBReader.open({ size: 10, read: async () => new Uint8Array(10) }),
    ).rejects.toThrow()
  })
})
