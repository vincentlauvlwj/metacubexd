import type { MMDBByteSource } from './mmdb'

const DATABASE_NAME = 'metacubexd-earth-geoip'
const MANIFESTS = 'manifests'
const CHUNKS = 'chunks'
const STAGING = 'staging'
const CHUNK_SIZE = 256 * 1024
const BATCH_SIZE = 8
const STAGING_TTL = 24 * 60 * 60 * 1000
let databasePromise: Promise<IDBDatabase> | undefined

export interface GeoIPFileManifest {
  generation: string
  size: number
  updatedAt: number
}

export class GeoIPChunkStoreError extends Error {
  constructor(
    readonly code: 'storage' | 'stream',
    cause?: unknown,
  ) {
    super(`GeoIP chunk store ${code} error`, { cause })
  }
}

function openDatabase() {
  if (databasePromise) return databasePromise
  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1)
    let blocked = false
    request.onupgradeneeded = () => {
      for (const name of [MANIFESTS, CHUNKS, STAGING]) {
        request.result.createObjectStore(name)
      }
    }
    request.onsuccess = () => {
      const db = request.result
      if (blocked) {
        db.close()
        return
      }
      db.onversionchange = () => {
        db.close()
        databasePromise = undefined
      }
      db.onclose = () => {
        databasePromise = undefined
      }
      resolve(db)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      blocked = true
      reject(new GeoIPChunkStoreError('storage'))
    }
  }).catch((error: unknown) => {
    databasePromise = undefined
    throw error
  })
  return databasePromise
}

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function complete(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new GeoIPChunkStoreError('storage'))
  })
}

function generationRange(key: string, generation: string) {
  return IDBKeyRange.bound([key, generation, 0], [key, generation, Infinity])
}

function removeChunks(tx: IDBTransaction, key: string, generation: string) {
  tx.objectStore(CHUNKS).delete(generationRange(key, generation))
}

async function getManifest(
  key: string,
): Promise<GeoIPFileManifest | undefined> {
  const db = await openDatabase()
  const tx = db.transaction([MANIFESTS, STAGING, CHUNKS], 'readwrite')
  const manifest = tx.objectStore(MANIFESTS).get(key)
  // A terminated tab cannot send cancel. Reap its staging data on a later
  // visit, allowing other tabs that are still writing to keep their chunks.
  const cutoff = Date.now() - STAGING_TTL
  const pending = tx
    .objectStore(STAGING)
    .openCursor(IDBKeyRange.bound([key], [key, []]))
  pending.onsuccess = () => {
    const cursor = pending.result
    if (!cursor) return
    if (cursor.value < cutoff) {
      const [, generation] = cursor.primaryKey as [string, string]
      removeChunks(tx, key, generation)
      cursor.delete()
    }
    cursor.continue()
  }
  await complete(tx)
  return manifest.result
}

async function discard(key: string, generation: string) {
  const db = await openDatabase()
  const tx = db.transaction([CHUNKS, STAGING], 'readwrite')
  removeChunks(tx, key, generation)
  tx.objectStore(STAGING).delete([key, generation])
  await complete(tx)
}

async function stageStream(
  key: string,
  stream: ReadableStream<Uint8Array>,
  signal: AbortSignal,
): Promise<GeoIPFileManifest> {
  const db = await openDatabase()
  const generation = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
  const stageKey = [key, generation]
  const reader = stream.getReader()
  const abort = () => {
    void reader.cancel(signal.reason).catch(() => {})
  }
  signal.addEventListener('abort', abort, { once: true })
  let bytes = new Uint8Array(CHUNK_SIZE)
  let filled = 0
  let size = 0
  let index = 0
  let batch: ArrayBuffer[] = []

  async function flush() {
    if (!batch.length) return
    signal.throwIfAborted()
    const tx = db.transaction([CHUNKS, STAGING], 'readwrite')
    const stages = tx.objectStore(STAGING)
    const lease = stages.get(stageKey)
    lease.onsuccess = () => {
      if (lease.result === undefined) {
        tx.abort()
        return
      }
      stages.put(Date.now(), stageKey)
      const store = tx.objectStore(CHUNKS)
      for (const buffer of batch) store.put(buffer, [key, generation, index++])
    }
    await complete(tx)
    batch = []
  }

  try {
    signal.throwIfAborted()
    const start = db.transaction(STAGING, 'readwrite')
    start.objectStore(STAGING).add(Date.now(), stageKey)
    await complete(start)

    while (true) {
      signal.throwIfAborted()
      const part = await reader.read().catch((error: unknown) => {
        throw new GeoIPChunkStoreError('stream', error)
      })
      if (part.done) break
      size += part.value.length
      let offset = 0
      while (offset < part.value.length) {
        const count = Math.min(
          bytes.length - filled,
          part.value.length - offset,
        )
        bytes.set(part.value.subarray(offset, offset + count), filled)
        filled += count
        offset += count
        if (filled === CHUNK_SIZE) {
          batch.push(bytes.buffer)
          if (batch.length === BATCH_SIZE) await flush()
          bytes = new Uint8Array(CHUNK_SIZE)
          filled = 0
        }
      }
    }
    signal.throwIfAborted()
    if (!size) throw new GeoIPChunkStoreError('stream')
    if (filled) batch.push(bytes.slice(0, filled).buffer)
    await flush()
    return { generation, size, updatedAt: Date.now() }
  } catch (error) {
    await reader.cancel().catch(() => {})
    await discard(key, generation).catch(() => {})
    if (signal.aborted || error instanceof GeoIPChunkStoreError) throw error
    throw new GeoIPChunkStoreError('storage', error)
  } finally {
    signal.removeEventListener('abort', abort)
    reader.releaseLock()
  }
}

async function activate(key: string, manifest: GeoIPFileManifest) {
  const db = await openDatabase()
  const tx = db.transaction([MANIFESTS, CHUNKS, STAGING], 'readwrite')
  const stages = tx.objectStore(STAGING)
  const stageKey = [key, manifest.generation]
  const stage = stages.get(stageKey)
  stage.onsuccess = () => {
    if (stage.result === undefined) {
      tx.abort()
      return
    }
    const manifests = tx.objectStore(MANIFESTS)
    const current = manifests.get(key)
    current.onsuccess = () => {
      if (current.result) removeChunks(tx, key, current.result.generation)
      manifests.put(manifest, key)
      stages.delete(stageKey)
    }
  }
  await complete(tx)
}

async function invalidate(key: string, generation: string) {
  const db = await openDatabase()
  const tx = db.transaction([MANIFESTS, CHUNKS], 'readwrite')
  const manifests = tx.objectStore(MANIFESTS)
  const current = manifests.get(key)
  current.onsuccess = () => {
    if (current.result?.generation === generation) {
      manifests.delete(key)
      removeChunks(tx, key, generation)
    }
  }
  await complete(tx)
}

function createSource(
  key: string,
  manifest: GeoIPFileManifest,
  cacheLimit: number,
): MMDBByteSource {
  const chunks = new Map<number, Promise<Uint8Array>>()

  async function readChunk(index: number): Promise<Uint8Array> {
    const db = await openDatabase()
    const request = db
      .transaction(CHUNKS)
      .objectStore(CHUNKS)
      .get([key, manifest.generation, index])
    const buffer = await result(request)
    if (
      !(buffer instanceof ArrayBuffer) ||
      buffer.byteLength !==
        Math.min(CHUNK_SIZE, manifest.size - index * CHUNK_SIZE)
    ) {
      throw new Error(`Missing or incomplete GeoIP database chunk ${index}`)
    }
    return new Uint8Array(buffer)
  }

  function load(index: number) {
    const cached = chunks.get(index)
    if (cached) {
      chunks.delete(index)
      chunks.set(index, cached)
      return cached
    }
    const pending = readChunk(index).catch((error: unknown) => {
      chunks.delete(index)
      throw error
    })
    chunks.set(index, pending)
    if (chunks.size > cacheLimit) chunks.delete(chunks.keys().next().value!)
    return pending
  }

  return {
    size: manifest.size,
    async read(offset, length) {
      if (
        !Number.isSafeInteger(offset) ||
        !Number.isSafeInteger(length) ||
        offset < 0 ||
        length < 0 ||
        offset + length > manifest.size
      ) {
        throw new RangeError('Invalid GeoIP database byte range')
      }
      if (!length) return new Uint8Array()
      let index = Math.floor(offset / CHUNK_SIZE)
      let start = offset % CHUNK_SIZE
      let chunk = await load(index)
      if (start + length <= chunk.length)
        return chunk.subarray(start, start + length)
      const bytes = new Uint8Array(length)
      let copied = 0
      while (copied < length) {
        const part = chunk.subarray(start, start + length - copied)
        bytes.set(part, copied)
        copied += part.length
        if (copied < length) chunk = await load(++index)
        start = 0
      }
      return bytes
    },
  }
}

export const geoIPChunkStore = {
  getManifest,
  stageStream,
  activate,
  discard,
  invalidate,
  createSource,
}
