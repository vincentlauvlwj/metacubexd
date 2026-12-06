import type { ConnectionRawMessage } from '~/types'

type TopologyConnection = Pick<
  ConnectionRawMessage,
  'rule' | 'rulePayload' | 'chains'
> & {
  metadata: Pick<ConnectionRawMessage['metadata'], 'sourceIP'>
}

export interface TopologyNode {
  id: string
  name: string
  depth: number
}

export interface TopologyLink {
  source: string
  target: string
  count: number
  value: number
}

export interface Topology {
  nodes: TopologyNode[]
  links: TopologyLink[]
}

// Adapted from zashboard's overview/topology.ts. A name can occur in several
// columns (even on the same route), so its column is part of its graph ID.
export function buildTopology(
  connections: readonly TopologyConnection[],
  sourceLabel: (ip: string) => string,
): Topology {
  const nodes = new Map<string, TopologyNode>()
  const outgoing = new Map<string, Map<string, number>>()
  function node(name: string, depth: number) {
    const id = `${depth}:${name}`
    if (!nodes.has(id)) nodes.set(id, { id, name, depth })
    return id
  }
  function connect(source: string, target: string) {
    let targets = outgoing.get(source)
    if (!targets) {
      targets = new Map()
      outgoing.set(source, targets)
    }
    targets.set(target, (targets.get(target) ?? 0) + 1)
  }
  for (const { metadata, rule, rulePayload, chains } of connections) {
    const exit = chains?.[0]
    const entry = chains?.at(-1)
    if (!exit || !entry) continue
    const source = node(sourceLabel(metadata.sourceIP), 0)
    const match = node(rulePayload ? `${rule}: ${rulePayload}` : rule || '—', 1)
    const destination = node(exit, 3)
    connect(source, match)
    if (entry === exit) {
      connect(match, destination)
    } else {
      const group = node(entry, 2)
      connect(match, group)
      connect(group, destination)
    }
  }
  const links: TopologyLink[] = []
  for (const [source, targets] of outgoing) {
    for (const [target, count] of targets) {
      links.push({ source, target, count, value: 10 * Math.log10(count + 1) })
    }
  }
  return {
    nodes: Array.from(nodes.values()).sort(
      (a, b) => a.depth - b.depth || a.name.localeCompare(b.name),
    ),
    links,
  }
}
