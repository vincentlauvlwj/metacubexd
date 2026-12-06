import type { GeoWorkerResponse } from '../earth/types'
import { describe, expect, it, vi } from 'vitest'
import { useGlobeDatabase } from '../useGlobeDatabase'
import { useGlobeDNS } from '../useGlobeDNS'

const mocks = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('~/composables/useApi', () => ({
  useRequest: () => ({ get: mocks.get }),
}))

class MockWorker {
  static latest: MockWorker
  onerror?: () => void
  onmessage?: (event: { data: GeoWorkerResponse }) => void
  terminate = vi.fn()
  postMessage = vi.fn()

  constructor() {
    MockWorker.latest = this
  }
}

describe('globe database lifecycle', () => {
  it('opens the cache without initiating a download, and releases lookups on worker failure', async () => {
    vi.stubGlobal('Worker', MockWorker)
    const db = useGlobeDatabase()
    db.initialize()
    const worker = MockWorker.latest
    expect(worker.postMessage.mock.calls).toEqual([[{ type: 'init' }]])
    worker.onmessage?.({ data: { type: 'status', status: 'ready' } })
    const lookup = db.lookup(['192.0.2.1'], 'en')
    worker.onerror?.()
    await expect(lookup).resolves.toEqual({})
    expect(db.status.value).toBe('error')
    expect(worker.terminate).toHaveBeenCalledOnce()
    db.dispose()
  })

  it('waits for cancellation acknowledgement before terminating an in-flight download', () => {
    vi.stubGlobal('Worker', MockWorker)
    const db = useGlobeDatabase()
    db.initialize()
    const worker = MockWorker.latest
    worker.onmessage?.({ data: { type: 'status', status: 'idle' } })
    db.download()
    db.dispose()
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'cancel' })
    worker.onmessage?.({
      data: { type: 'status', status: 'downloading', received: 100 },
    })
    expect(worker.terminate).not.toHaveBeenCalled()
    worker.onmessage?.({
      data: { type: 'status', status: 'idle', cancelled: true },
    })
    expect(worker.terminate).toHaveBeenCalledOnce()
  })
})

describe('globe DNS lifecycle', () => {
  it('returns immediately, bounds lookups, and discards old controller responses after disposal', async () => {
    const onResolved = vi.fn()
    const dns = useGlobeDNS(onResolved)
    let finish!: (value: unknown) => void
    const delayed = new Promise((resolve) => {
      finish = resolve
    })
    mocks.get.mockReturnValue({ json: () => delayed })
    const hosts = Array.from(
      { length: 20 },
      (_, index) => `host-${index}.example`,
    )
    await expect(dns.resolve(hosts)).resolves.toEqual({})
    await dns.resolve(hosts)
    expect(mocks.get).toHaveBeenCalledTimes(6)
    const signal = mocks.get.mock.calls[0]![1].signal as AbortSignal
    dns.dispose()
    expect(signal.aborted).toBe(true)
    finish({ Answer: [{ type: 1, data: '192.0.2.1', TTL: 60 }] })
    await delayed
    await Promise.resolve()
    expect(onResolved).not.toHaveBeenCalled()
  })
})
