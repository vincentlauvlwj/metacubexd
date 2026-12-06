import type { EarthLocation } from '../types'
import type { Connection } from '~/types'
import { describe, expect, it, vi } from 'vitest'
import { buildEarthRoutes, createEarthConnectionSnapshot } from '../routes'

function connection(
  id: string,
  metadata: Partial<Connection['metadata']> = {},
  counters: Partial<Omit<Connection, 'metadata'>> = {},
): Connection {
  return {
    id,
    download: 30,
    upload: 10,
    downloadSpeed: 3,
    uploadSpeed: 1,
    chains: ['DIRECT'],
    rule: '',
    rulePayload: '',
    start: '',
    ...counters,
    metadata: {
      network: 'tcp',
      type: 'HTTP',
      destinationIP: '',
      destinationPort: '443',
      dnsMode: '',
      host: '',
      inboundIP: '',
      inboundName: '',
      inboundPort: '',
      inboundUser: '',
      process: '',
      processPath: '',
      remoteDestination: '',
      sniffHost: '',
      sourceIP: '',
      sourcePort: '',
      specialProxy: '',
      specialRules: '',
      uid: 0,
      ...metadata,
    },
  }
}

describe('live connection snapshot', () => {
  it('sets a baseline on the first frame and computes bytes per elapsed second', () => {
    const snapshots = createEarthConnectionSnapshot()
    expect(snapshots.update([connection('a')], 0)[0]).toMatchObject({
      downloadSpeed: 0,
      uploadSpeed: 0,
    })
    expect(
      snapshots.update(
        [connection('a', {}, { download: 80, upload: 20 })],
        2500,
      )[0],
    ).toMatchObject({ downloadSpeed: 20, uploadSpeed: 4 })
  })

  it('drops closed connections and clears counters when the endpoint changes', () => {
    const snapshots = createEarthConnectionSnapshot()
    snapshots.update([connection('a')], 1000)
    expect(snapshots.update([], 2000)).toEqual([])
    const fresh = connection('a', {}, { download: 650 })
    expect(snapshots.update([fresh], 3000)[0]?.downloadSpeed).toBe(0)
    snapshots.reset()
    expect(
      snapshots.update([connection('a', {}, { download: 1000 })], 4000)[0]
        ?.downloadSpeed,
    ).toBe(0)
  })

  it('keeps rates finite and nonnegative when counters or the timestamp reset', () => {
    const snapshots = createEarthConnectionSnapshot()
    snapshots.update([connection('a')], 1000)
    expect(
      snapshots.update([connection('a', {}, { download: 80 })], 1000)[0]
        ?.downloadSpeed,
    ).toBe(0)
    expect(
      snapshots.update([connection('a', {}, { download: 10 })], 1500)[0]
        ?.downloadSpeed,
    ).toBe(0)
  })
})

const originIP = '1.1.1.1'
const ipv4 = '8.8.8.8'
const ipv6 = '2001:db8:0:0:0:0:0:1'

function location(
  ip: string,
  latitude: number,
  longitude: number,
): EarthLocation {
  return { ip, latitude, longitude, city: '', country: '' }
}

const geo = {
  [originIP]: location(originIP, 1, 2),
  [ipv4]: location(ipv4, 3, 4),
  [ipv6]: location(ipv6, 3, 4),
}

const isDirect = (row: Connection) => row.chains[0] === 'DIRECT'

describe('earth routes', () => {
  it('uses the direct remote address and the proxied destination, merging a shared city', async () => {
    const rows = [
      connection('a', {
        host: 'one.test',
        remoteDestination: '[2001:db8::1]:443',
      }),
      connection(
        'b',
        {
          host: 'two.test',
          destinationIP: ipv4,
          remoteDestination: '9.9.9.9:443',
        },
        { chains: ['proxy'], download: 40 },
      ),
    ]
    const lookup = vi.fn(async () => geo)
    const { routes } = await buildEarthRoutes(
      rows,
      originIP,
      'en',
      lookup,
      isDirect,
    )
    expect(lookup).toHaveBeenCalledWith([originIP, ipv6, ipv4], 'en')
    expect(routes).toHaveLength(1)
    expect(routes[0]).toMatchObject({
      path: [
        { role: 'origin', ip: originIP },
        { role: 'destination', ip: ipv6 },
      ],
      connections: 2,
      direct: false,
      upload: 2,
      download: 6,
      topHosts: [
        { host: 'two.test', downloaded: 40 },
        { host: 'one.test', downloaded: 30 },
      ],
    })
  })

  it('resolves each unknown host once and uses a valid origin hint if its IP is unmapped', async () => {
    const rows = [
      connection('1', { sniffHost: 'Example.NET.' }),
      connection('2', { host: 'example.net' }),
      connection('3', { host: 'unmapped.net' }),
    ]
    const resolve = vi.fn(async () => ({ 'example.net': ipv4 }))
    const { origin, routes } = await buildEarthRoutes(
      rows,
      originIP,
      'en',
      async () => ({ [ipv4]: geo[ipv4] }),
      isDirect,
      { latitude: 10, longitude: 20, city: 'Start', country: 'A' },
      resolve,
    )
    expect(resolve).toHaveBeenCalledWith(['example.net', 'unmapped.net'])
    expect(origin).toMatchObject({ latitude: 10, longitude: 20, city: 'Start' })
    expect(routes[0]).toMatchObject({ direct: true, connections: 2 })
  })

  it('ranks five distinct hosts by their total bytes across every connection', async () => {
    const hosts: [string, number][] = [
      ['a.test', 70],
      ['b.test', 65],
      ['c.test', 60],
      ['d.test', 55],
      ['e.test', 50],
      ['same.test', 40],
      ['SAME.TEST.', 40],
    ]
    const rows = hosts.map(([host, download], id) =>
      connection(String(id), { host, destinationIP: ipv4 }, { download }),
    )
    const { routes } = await buildEarthRoutes(
      rows,
      originIP,
      'en',
      async () => geo,
      isDirect,
    )
    expect(routes[0]?.topHosts).toEqual([
      { host: 'same.test', downloaded: 80 },
      { host: 'a.test', downloaded: 70 },
      { host: 'b.test', downloaded: 65 },
      { host: 'c.test', downloaded: 60 },
      { host: 'd.test', downloaded: 55 },
    ])
  })

  it('skips unresolved or invalid coordinates and an invalid origin', async () => {
    const rows = [connection('a', { destinationIP: ipv4 })]
    const lookup = vi.fn(async () => ({
      ...geo,
      [ipv4]: location(ipv4, 91, 0),
    }))
    expect(
      (await buildEarthRoutes(rows, originIP, 'en', lookup, isDirect)).routes,
    ).toEqual([])
    expect(
      await buildEarthRoutes(rows, 'unknown', 'en', lookup, isDirect),
    ).toEqual({ routes: [], origin: null })
  })
})
