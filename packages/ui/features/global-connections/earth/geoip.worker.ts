/// <reference lib="webworker" />

import type { CityResponse } from 'mmdb-lib'
import type { GeoIPFileManifest } from './geoip-chunk-store'
import type {
  EarthLocation,
  GeoDatabaseError,
  GeoWorkerRequest,
  GeoWorkerResponse,
} from './types'
import { geoIPChunkStore, GeoIPChunkStoreError } from './geoip-chunk-store'
import { AsyncMMDBReader } from './mmdb'
import { DBIP_CITY_URL, DBIP_STORED_BYTES } from './types'

declare const self: DedicatedWorkerGlobalScope

const DATABASE_KEY = `earth:${DBIP_CITY_URL}`
const DATABASE_TTL = 30 * 24 * 60 * 60 * 1000
const STORAGE_HEADROOM = 16 * 1024 * 1024
const LOOKUP_CONCURRENCY = 16
const CITY_CHUNK_CACHE_MAX = 64

class WorkerError extends Error {
  constructor(readonly code: GeoDatabaseError) {
    super(code)
  }
}

let reader: AsyncMMDBReader<CityResponse> | null = null
let readerGeneration: string | null = null
let reloadReaderPromise: Promise<AsyncMMDBReader<CityResponse> | null> | null =
  null
let downloadController: AbortController | null = null

const post = (message: GeoWorkerResponse) => self.postMessage(message)

const createReader = async (manifest: GeoIPFileManifest) => {
  const nextReader = await AsyncMMDBReader.open<CityResponse>(
    geoIPChunkStore.createSource(DATABASE_KEY, manifest, CITY_CHUNK_CACHE_MAX),
  )

  if (!/city/i.test(nextReader.metadata.databaseType)) {
    throw new WorkerError('invalid')
  }

  return nextReader
}

const installReader = (
  nextReader: AsyncMMDBReader<CityResponse>,
  manifest: GeoIPFileManifest,
) => {
  reader = nextReader
  readerGeneration = manifest.generation
}

let initTask: Promise<void> | null = null
let downloadTask: Promise<void> | null = null
let cancellation = 0

const init = async () => {
  const epoch = cancellation
  post({ type: 'status', status: 'checking' })

  try {
    const cached = await geoIPChunkStore.getManifest(DATABASE_KEY)

    if (cached) {
      post({ type: 'status', status: 'loading-cache' })

      try {
        installReader(await createReader(cached), cached)
        post({ type: 'status', status: 'ready' })

        if (
          epoch === cancellation &&
          Date.now() - cached.updatedAt > DATABASE_TTL
        )
          startDownload(true)
        return
      } catch {
        reader = null
        readerGeneration = null
        await geoIPChunkStore
          .invalidate(DATABASE_KEY, cached.generation)
          .catch(() => {})
      }
    }

    post({
      type: 'status',
      status: 'idle',
      recoveredCorruptCache: Boolean(cached),
    })
  } catch {
    post({ type: 'status', status: 'error', error: 'storage' })
  }
}

const ensureStorageSpace = async () => {
  try {
    const estimate = await navigator.storage?.estimate()

    if (estimate?.quota != null && estimate.usage != null) {
      const available = estimate.quota - estimate.usage

      if (available < DBIP_STORED_BYTES + STORAGE_HEADROOM) {
        throw new WorkerError('space')
      }
    }
  } catch (error) {
    if (error instanceof WorkerError) throw error
  }
}

const download = async (background: boolean, controller: AbortController) => {
  if (typeof DecompressionStream === 'undefined') {
    if (!background)
      post({ type: 'status', status: 'error', error: 'unsupported' })
    return
  }
  let staged: GeoIPFileManifest | undefined
  try {
    if (!background)
      post({ type: 'status', status: 'downloading', received: 0 })
    await ensureStorageSpace()
    controller.signal.throwIfAborted()
    const response = await fetch(DBIP_CITY_URL, { signal: controller.signal })
    if (!response.ok || !response.body) throw new WorkerError('network')

    const total = Number(response.headers.get('content-length')) || undefined
    let received = 0
    let lastProgress = 0
    const progressStream = new TransformStream<
      Uint8Array<ArrayBuffer>,
      BufferSource
    >({
      transform(chunk, streamController) {
        received += chunk.byteLength
        const now = performance.now()
        if (!background && (now - lastProgress > 100 || received === total)) {
          post({ type: 'status', status: 'downloading', received, total })
          lastProgress = now
        }
        streamController.enqueue(chunk)
      },
    })
    const stream = response.body
      .pipeThrough(progressStream)
      .pipeThrough(new DecompressionStream('gzip'))
    try {
      staged = await geoIPChunkStore.stageStream(
        DATABASE_KEY,
        stream,
        controller.signal,
      )
    } catch (error) {
      if (controller.signal.aborted) throw error
      if (error instanceof GeoIPChunkStoreError && error.code === 'stream')
        throw new WorkerError('decompress')
      throw new WorkerError('storage')
    }
    controller.signal.throwIfAborted()
    const nextReader = await createReader(staged).catch(() => {
      throw new WorkerError('invalid')
    })
    controller.signal.throwIfAborted()
    await geoIPChunkStore.activate(DATABASE_KEY, staged).catch(() => {
      throw new WorkerError('storage')
    })
    installReader(nextReader, staged)
    staged = undefined
    post({ type: 'status', status: 'ready' })
  } catch (error) {
    if (staged)
      await geoIPChunkStore
        .discard(DATABASE_KEY, staged.generation)
        .catch(() => {})
    if (!background && !controller.signal.aborted) {
      post({
        type: 'status',
        status: 'error',
        error: error instanceof WorkerError ? error.code : 'network',
      })
    }
  }
}

function startDownload(background = false) {
  if (downloadTask) return
  const controller = new AbortController()
  downloadController = controller
  downloadTask = download(background, controller).finally(() => {
    downloadController = null
    downloadTask = null
  })
}

async function cancel() {
  cancellation++
  downloadController?.abort()
  await Promise.all([initTask, downloadTask])
  post({ type: 'status', status: reader ? 'ready' : 'idle', cancelled: true })
}

const localizedName = (names: unknown, locale: string) => {
  if (!names || typeof names !== 'object') return ''

  const values = names as Record<string, string | undefined>
  const language = locale.toLowerCase()

  if (language.startsWith('zh'))
    return values['zh-CN'] ?? values.zh ?? values.en ?? ''
  if (language.startsWith('ru')) return values.ru ?? values.en ?? ''
  return values[locale] ?? values[language.split('-')[0]!] ?? values.en ?? ''
}

const cityDisplayName = (name: string) =>
  name.replace(/\s*(?:(?:\([^()]*\)|（[^（）]*）)\s*)+$/u, '').trim()

const reloadReaderAfterFailure = (
  failedReader: AsyncMMDBReader<CityResponse>,
  failedGeneration: string | null,
) => {
  if (reader && reader !== failedReader) return Promise.resolve(reader)
  if (reloadReaderPromise) return reloadReaderPromise

  reloadReaderPromise = (async () => {
    const manifest = await geoIPChunkStore.getManifest(DATABASE_KEY)

    if (!manifest || manifest.generation === failedGeneration) return null

    const nextReader = await createReader(manifest)

    installReader(nextReader, manifest)
    return nextReader
  })()
    .catch(() => null)
    .finally(() => {
      reloadReaderPromise = null
    })

  return reloadReaderPromise
}

const locate = async (
  ip: string,
  locale: string,
): Promise<EarthLocation | null> => {
  const lookupReader = reader
  const lookupGeneration = readerGeneration

  if (!lookupReader) return null

  let match: CityResponse | null

  try {
    match = await lookupReader.get(ip)
  } catch {
    const replacement = await reloadReaderAfterFailure(
      lookupReader,
      lookupGeneration,
    )

    if (!replacement) return null

    try {
      match = await replacement.get(ip)
    } catch {
      return null
    }
  }

  const latitude = match?.location?.latitude
  const longitude = match?.location?.longitude

  return latitude == null || longitude == null
    ? null
    : {
        ip,
        latitude,
        longitude,
        city: cityDisplayName(localizedName(match?.city?.names, locale)),
        country: localizedName(match?.country?.names, locale),
      }
}

const lookup = async (id: number, ips: string[], locale: string) => {
  const locations: Record<string, EarthLocation | null> = {}
  let nextIndex = 0

  const workers = Array.from(
    { length: Math.min(LOOKUP_CONCURRENCY, ips.length) },
    async () => {
      while (nextIndex < ips.length) {
        const ip = ips[nextIndex++]!

        locations[ip] = await locate(ip, locale)
      }
    },
  )

  await Promise.all(workers)
  post({ type: 'lookup', id, locations })
}

self.onmessage = ({ data }: MessageEvent<GeoWorkerRequest>) => {
  switch (data.type) {
    case 'init':
      initTask ??= init().finally(() => {
        initTask = null
      })
      break
    case 'download':
      startDownload()
      break
    case 'cancel':
      void cancel()
      break
    case 'lookup':
      void lookup(data.id, data.ips, data.locale)
      break
  }
}
