import type {
  EarthLocation,
  GeoDatabaseError,
  GeoDatabaseStatus,
  GeoWorkerRequest,
  GeoWorkerResponse,
} from './earth/types'
import { ref } from 'vue'
import { DBIP_COMPRESSED_BYTES } from './earth/types'

type Locations = Record<string, EarthLocation | null>

export function useGlobeDatabase() {
  const status = ref<GeoDatabaseStatus>('checking')
  const error = ref<GeoDatabaseError>()
  const recoveredCorruptCache = ref(false)
  const received = ref(0)
  const total = ref(DBIP_COMPRESSED_BYTES)
  const cache = new Map<string, EarthLocation | null>()
  const pending = new Map<number, (result: Locations) => void>()
  let worker: Worker | undefined
  let lookupID = 0
  let requestedDownload = false

  function post(message: GeoWorkerRequest) {
    worker?.postMessage(message)
  }

  function releaseLookups() {
    for (const resolve of pending.values()) resolve({})
    pending.clear()
    cache.clear()
  }

  function workerFailed() {
    status.value = 'error'
    error.value = 'unknown'
    worker?.terminate()
    worker = undefined
    releaseLookups()
  }

  function handleMessage({ data }: MessageEvent<GeoWorkerResponse>) {
    if (data.type === 'lookup') {
      pending.get(data.id)?.(data.locations)
      pending.delete(data.id)
      return
    }
    status.value = data.status
    error.value = data.error
    recoveredCorruptCache.value = !!data.recoveredCorruptCache
    if (data.received !== undefined) received.value = data.received
    if (data.total !== undefined) total.value = data.total
    if (data.status !== 'downloading') releaseLookups()
  }

  function initialize() {
    status.value = 'checking'
    try {
      worker ??= new Worker(
        new URL('./earth/geoip.worker.ts', import.meta.url),
        { type: 'module' },
      )
      worker.onmessage = handleMessage
      worker.onerror = workerFailed
      worker.onmessageerror = workerFailed
      post({ type: 'init' })
    } catch {
      workerFailed()
    }
  }

  function download() {
    if (!worker || status.value === 'downloading') return
    requestedDownload = true
    received.value = 0
    total.value = DBIP_COMPRESSED_BYTES
    status.value = 'downloading'
    post({ type: 'download' })
  }

  function retry() {
    if (!worker || !requestedDownload) initialize()
    else download()
  }

  async function lookup(ips: string[], locale: string): Promise<Locations> {
    if (!worker || status.value !== 'ready') return {}
    const result: Locations = {}
    const missing: string[] = []
    for (const ip of ips) {
      const key = `${locale}/${ip}`
      if (cache.has(key)) result[ip] = cache.get(key) ?? null
      else missing.push(ip)
    }
    if (missing.length) {
      const id = ++lookupID
      const fresh = await new Promise<Locations>((resolve) => {
        pending.set(id, resolve)
        try {
          post({ type: 'lookup', id, ips: missing, locale })
        } catch {
          workerFailed()
        }
      })
      Object.assign(result, fresh)
      for (const [ip, location] of Object.entries(fresh)) {
        cache.set(`${locale}/${ip}`, location)
      }
      while (cache.size > 8192) cache.delete(cache.keys().next().value!)
    }
    return result
  }

  const cancel = () => post({ type: 'cancel' })

  function dispose() {
    releaseLookups()
    const current = worker
    worker = undefined
    if (!current) return
    current.onmessage = null
    current.onerror = null
    current.onmessageerror = null
    // Let the worker roll back its staged IndexedDB chunks before closing it.
    const finish = () => {
      window.clearTimeout(timeout)
      current.terminate()
    }
    const timeout = window.setTimeout(finish, 5000)
    current.onmessage = ({ data }: MessageEvent<GeoWorkerResponse>) => {
      if (data.type === 'status' && data.cancelled) finish()
    }
    current.onerror = finish
    current.onmessageerror = finish
    current.postMessage({ type: 'cancel' } satisfies GeoWorkerRequest)
  }

  return {
    status,
    error,
    received,
    total,
    recoveredCorruptCache,
    initialize,
    lookup,
    download,
    cancel,
    retry,
    dispose,
  }
}
