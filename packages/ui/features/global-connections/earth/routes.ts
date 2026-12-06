import type { EarthLocation, EarthLocationHint, EarthRoute } from './types'
import type { Connection, ConnectionRawMessage } from '~/types'
import * as ipaddr from 'ipaddr.js'

// The overview receives raw counters even when the connections table is paused.
export function createEarthConnectionSnapshot() {
  let previous = new Map<string, ConnectionRawMessage>()
  let previousTime = 0

  return {
    update(
      rows: readonly ConnectionRawMessage[],
      now = performance.now(),
    ): Connection[] {
      const seconds = (now - previousTime) / 1000
      const next = new Map<string, ConnectionRawMessage>()
      const connections = rows.map((row) => {
        const last = previous.get(row.id)
        next.set(row.id, row)
        return {
          ...row,
          uploadSpeed:
            last && seconds > 0
              ? Math.max(0, row.upload - last.upload) / seconds
              : 0,
          downloadSpeed:
            last && seconds > 0
              ? Math.max(0, row.download - last.download) / seconds
              : 0,
        }
      })
      previous = next
      previousTime = now
      return connections
    },
    reset() {
      previous.clear()
      previousTime = 0
    },
  }
}

interface LocatedCoordinates {
  latitude: number
  longitude: number
}

interface RouteCandidate {
  destinationIP: string | null
  resolutionHost: string
  upload: number
  download: number
  host: string
  downloaded: number
  direct: boolean
}

const normalizeIP = (value: string) => {
  try {
    return ipaddr.parse(value).toNormalizedString()
  } catch {
    return null
  }
}

const destinationIP = (rawValue: string) => {
  const value = rawValue.trim()

  if (!value) return null

  const bareIP = normalizeIP(value)

  if (bareIP) return bareIP

  if (value.startsWith('[')) {
    const closingBracket = value.indexOf(']')

    if (closingBracket > 1) return normalizeIP(value.slice(1, closingBracket))
  }

  const lastColon = value.lastIndexOf(':')

  if (lastColon > 0 && /^\d+$/.test(value.slice(lastColon + 1))) {
    return normalizeIP(value.slice(0, lastColon))
  }

  return null
}

const extractCandidates = (
  connections: readonly Connection[],
  isDirect: (row: Connection) => boolean,
): RouteCandidate[] => {
  const candidates: RouteCandidate[] = []

  for (const connection of connections) {
    const direct = isDirect(connection)
    const { metadata } = connection
    const rawHost = (
      metadata.host ||
      metadata.sniffHost ||
      metadata.destinationIP ||
      ''
    )
      .trim()
      .replace(/\.$/, '')
      .toLowerCase()
    // remoteDestination can identify the proxy server for a proxied connection.
    const destination =
      (direct && destinationIP(metadata.remoteDestination || '')) ||
      destinationIP(metadata.destinationIP || '') ||
      destinationIP(rawHost)

    if (!destination && !rawHost) continue

    candidates.push({
      destinationIP: destination,
      resolutionHost: rawHost,
      upload: Math.max(0, connection.uploadSpeed),
      download: Math.max(0, connection.downloadSpeed),
      host: rawHost || destination || '',
      downloaded: Math.max(0, connection.download),
      direct,
    })
  }

  return candidates
}

const coordinateKey = ({ latitude, longitude }: EarthLocation) =>
  `${latitude.toFixed(4)},${longitude.toFixed(4)}`

const hasValidCoordinates = (
  location:
    Pick<EarthLocationHint, 'latitude' | 'longitude'> | EarthLocation | null,
): location is (EarthLocationHint | EarthLocation) & LocatedCoordinates =>
  location !== null &&
  location.latitude !== null &&
  location.longitude !== null &&
  Number.isFinite(location.latitude) &&
  Number.isFinite(location.longitude) &&
  location.latitude >= -90 &&
  location.latitude <= 90 &&
  location.longitude >= -180 &&
  location.longitude <= 180

const resolveOrigin = (
  ip: string,
  local: EarthLocation | null | undefined,
  preferred?: EarthLocationHint | null,
): EarthLocation | null => {
  let latitude: number
  let longitude: number

  if (preferred && hasValidCoordinates(preferred)) {
    latitude = preferred.latitude
    longitude = preferred.longitude
  } else if (local && hasValidCoordinates(local)) {
    latitude = local.latitude
    longitude = local.longitude
  } else {
    return null
  }

  return {
    ip,
    latitude,
    longitude,
    city: preferred?.city.trim() || local?.city || '',
    country: local?.country || preferred?.country.trim() || '',
  }
}

export const buildEarthRoutes = async (
  connections: readonly Connection[],
  originIP: string,
  locale: string,
  lookup: (
    ips: string[],
    locale: string,
  ) => Promise<Record<string, EarthLocation | null>>,
  isDirect: (row: Connection) => boolean,
  preferredOrigin?: EarthLocationHint | null,
  resolveDestinationIPs?: (
    hostnames: string[],
  ) => Promise<Record<string, string | null>>,
) => {
  const normalizedOrigin = normalizeIP(originIP)

  if (!normalizedOrigin) return { routes: [] as EarthRoute[], origin: null }

  const candidates = extractCandidates(connections, isDirect)
  const unresolvedHosts = [
    ...new Set(
      candidates
        .filter((candidate) => !candidate.destinationIP)
        .map((candidate) => candidate.resolutionHost),
    ),
  ]
  const resolvedIPs =
    resolveDestinationIPs && unresolvedHosts.length > 0
      ? await resolveDestinationIPs(unresolvedHosts)
      : {}

  for (const candidate of candidates) {
    if (!candidate.destinationIP) {
      candidate.destinationIP = normalizeIP(
        resolvedIPs[candidate.resolutionHost] ?? '',
      )
    }
  }

  const resolvedCandidates = candidates.filter(
    (candidate): candidate is RouteCandidate & { destinationIP: string } =>
      candidate.destinationIP !== null,
  )
  const ips = new Set<string>([normalizedOrigin])

  for (const candidate of resolvedCandidates) ips.add(candidate.destinationIP)

  const locations = await lookup([...ips], locale)
  const origin = resolveOrigin(
    normalizedOrigin,
    locations[normalizedOrigin],
    preferredOrigin,
  )

  if (!origin) return { routes: [] as EarthRoute[], origin: null }

  const aggregated = new Map<
    string,
    { route: EarthRoute; hosts: Map<string, number> }
  >()
  const originKey = `origin:${coordinateKey(origin)}`

  for (const candidate of resolvedCandidates) {
    const destination = locations[candidate.destinationIP]
    if (!destination || !hasValidCoordinates(destination)) continue

    const key = `${originKey}>destination:${coordinateKey(destination)}`
    let group = aggregated.get(key)
    if (!group) {
      group = {
        route: {
          key,
          direct: true,
          connections: 0,
          upload: 0,
          download: 0,
          topHosts: [],
          path: [
            { ...origin, role: 'origin' },
            { ...destination, role: 'destination' },
          ],
        },
        hosts: new Map(),
      }
      aggregated.set(key, group)
    }
    const { route, hosts } = group
    route.direct &&= candidate.direct
    route.connections++
    route.upload += candidate.upload
    route.download += candidate.download
    if (candidate.host)
      hosts.set(
        candidate.host,
        (hosts.get(candidate.host) ?? 0) + candidate.downloaded,
      )
  }

  const routes = Array.from(aggregated.values(), ({ route, hosts }) => {
    route.topHosts = Array.from(hosts, ([host, downloaded]) => ({
      host,
      downloaded,
    }))
      .sort((left, right) => right.downloaded - left.downloaded)
      .slice(0, 5)
    return route
  })
  return { routes, origin }
}
