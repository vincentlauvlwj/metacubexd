import { describe, expect, it } from 'vitest'
import { buildTopology } from '../topology'

const proxy = {
  metadata: { sourceIP: '192.0.2.1' },
  rule: 'Domain',
  rulePayload: 'example.org',
  chains: ['Exit', 'Relay', 'Group'],
}
const direct = { ...proxy, chains: ['DIRECT'] }
const label = (ip: string) => ip || 'Inner'

describe('connection topology', () => {
  it('counts active connections along each path and skips the entry for direct routes', () => {
    const { nodes, links } = buildTopology([proxy, direct, proxy], label)
    expect(nodes.map((node) => [node.depth, node.name])).toEqual([
      [0, '192.0.2.1'],
      [1, 'Domain: example.org'],
      [2, 'Group'],
      [3, 'DIRECT'],
      [3, 'Exit'],
    ])
    const id = (name: string) => nodes.find((node) => node.name === name)!.id
    expect(links).toHaveLength(4)
    for (const [from, to, count] of [
      ['192.0.2.1', 'Domain: example.org', 3],
      ['Domain: example.org', 'Group', 2],
      ['Group', 'Exit', 2],
      ['Domain: example.org', 'DIRECT', 1],
    ] as const) {
      expect(links).toContainEqual({
        source: id(from),
        target: id(to),
        count,
        value: Math.log10(1 + count) * 10,
      })
    }
  })

  it('keeps identical labels in different columns distinct and skips unrouted connections', () => {
    const match = {
      ...proxy,
      rule: 'DIRECT',
      rulePayload: '',
      chains: ['DIRECT'],
    }
    const { nodes, links } = buildTopology(
      [match, { ...proxy, chains: [] }],
      () => 'DIRECT',
    )
    expect(nodes.map((node) => node.name)).toEqual([
      'DIRECT',
      'DIRECT',
      'DIRECT',
    ])
    expect(new Set(nodes.map((node) => node.id)).size).toBe(3)
    expect(links).toHaveLength(2)
    expect(buildTopology([], label)).toEqual({ nodes: [], links: [] })
  })
})
