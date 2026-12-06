import type { IPInfo } from '~/types/network'
import * as ipaddr from 'ipaddr.js'
import ky from 'ky'
import { fetchIPInfo } from '~/composables/useIPInfo'

export const currentIPProviders = [
  'ipip.net',
  'ip.sb',
  'ipwho.is',
  'ipapi.is',
] as const
export type CurrentIPProvider = (typeof currentIPProviders)[number]

async function fetchIPIP(signal: AbortSignal): Promise<IPInfo> {
  const result = await ky
    .get('https://myip.ipip.net/json', {
      timeout: 10000,
      cache: 'no-store',
      signal,
    })
    .json<{ ret: string; data?: { ip: string; location?: string[] } }>()
  if (result.ret !== 'ok' || !result.data)
    throw new Error('ipip.net lookup failed')
  const [country, region, city, ...org] = result.data.location ?? []
  return {
    ip: result.data.ip,
    country,
    region,
    city,
    org: org.filter(Boolean).join(' '),
  }
}

export async function fetchCurrentIP(
  provider: CurrentIPProvider,
  signal: AbortSignal,
) {
  const info =
    provider === 'ipip.net'
      ? await fetchIPIP(signal)
      : await fetchIPInfo(provider, signal)
  if (!info.ip || !ipaddr.isValid(info.ip))
    throw new Error('Invalid IP address')
  return info
}

export function describeCurrentIP(provider: CurrentIPProvider, info: IPInfo) {
  const fields =
    provider === 'ipip.net'
      ? [info.country, info.region, info.city, info.org]
      : [info.country, info.org]
  return [
    ...new Set(fields.map((field) => field?.trim()).filter(Boolean)),
  ].join(' ')
}
