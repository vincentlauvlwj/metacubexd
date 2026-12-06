import type { DNSQuery } from '~/types'
import * as ipaddr from 'ipaddr.js'
import { useRequest } from '~/composables/useApi'

const MAX_PARALLEL = 6
const CACHE_SIZE = 4096

export function useGlobeDNS(onResolved: () => void) {
  // The parent keys this view by endpoint, so a resolver and all its requests
  // share the same controller URL, credentials and lifetime.
  const request = useRequest()
  const controller = new AbortController()
  const pending = new Set<string>()
  const cache = new Map<string, { ip: string | null; expiresAt: number }>()

  async function fetchHost(name: string) {
    for (const [type, recordType] of [
      ['A', 1],
      ['AAAA', 28],
    ] as const) {
      if (controller.signal.aborted) break
      try {
        const response = await request
          .get('dns/query', {
            searchParams: { name, type },
            signal: controller.signal,
            retry: 0,
          })
          .json<DNSQuery>()
        const answer = response.Answer?.find(
          (record) => record.type === recordType && ipaddr.isValid(record.data),
        )
        if (answer) {
          return {
            ip: ipaddr.parse(answer.data).toNormalizedString(),
            expiresAt: Date.now() + 1000 * Math.max(1, answer.TTL || 1),
          }
        }
      } catch {
        // The controller may support only one record type.
      }
    }
    return { ip: null, expiresAt: Date.now() + 30_000 }
  }

  async function resolve(hostnames: string[]) {
    const resolved: Record<string, string | null> = Object.create(null)
    if (controller.signal.aborted) return resolved
    // Return immediately so slow DNS never stalls already located routes.
    // Only look up hosts in the latest snapshot; never accumulate a work queue.
    for (const name of hostnames.slice(0, CACHE_SIZE)) {
      const hit = cache.get(name)
      if (hit && hit.expiresAt > Date.now()) {
        resolved[name] = hit.ip
      } else if (!pending.has(name) && pending.size < MAX_PARALLEL) {
        pending.add(name)
        void fetchHost(name).then((entry) => {
          pending.delete(name)
          if (controller.signal.aborted) return
          cache.delete(name)
          cache.set(name, entry)
          if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!)
          onResolved()
        })
      }
    }
    return resolved
  }

  function dispose() {
    controller.abort()
    cache.clear()
    pending.clear()
  }

  return { resolve, dispose }
}
