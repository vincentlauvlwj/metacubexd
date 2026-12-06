import ky from 'ky'
import { describe, expect, it, vi } from 'vitest'
import { describeCurrentIP, fetchCurrentIP } from '../providers'

vi.mock('ky', () => ({ default: { get: vi.fn() } }))

describe('current IP services', () => {
  const ip = '203.0.113.8'
  const signal = new AbortController().signal

  it.each([
    [
      'ipip.net',
      'https://myip.ipip.net/json',
      {
        ret: 'ok',
        data: { ip, location: ['中国', '上海', '上海', '', '电信'] },
      },
      '中国 上海 电信',
    ],
    [
      'ip.sb',
      'https://api.ip.sb/geoip',
      { ip, country: 'Japan', organization: 'ISP' },
      'Japan ISP',
    ],
    [
      'ipwho.is',
      'https://ipwho.is/',
      { ip, success: true, country: 'Japan', connection: { org: 'ISP' } },
      'Japan ISP',
    ],
    [
      'ipapi.is',
      'https://api.ipapi.is/',
      { ip, cc: 'JP', asn_org: 'ISP' },
      'JP ISP',
    ],
    [
      'ipapi.is',
      'https://api.ipapi.is/',
      { ip, location: { country: 'Japan' }, company: { name: 'ISP' } },
      'Japan ISP',
    ],
  ] as const)(
    'reads the public IP and location from %s',
    async (source, url, body, description) => {
      vi.mocked(ky.get).mockReturnValueOnce({
        json: async () => body,
      } as ReturnType<typeof ky.get>)
      const info = await fetchCurrentIP(source, signal)
      expect(ky.get).toHaveBeenCalledWith(
        url,
        expect.objectContaining({ cache: 'no-store', signal }),
      )
      expect(info.ip).toBe(ip)
      expect(describeCurrentIP(source, info)).toBe(description)
    },
  )

  it.each([
    ['ipip.net', { ret: 'failed', data: { ip } }],
    ['ipwho.is', { success: false, ip }],
    ['ipapi.is', { error: 'rate limit' }],
    ['ip.sb', { ip: 'invalid' }],
  ] as const)(
    'rejects unsuccessful or invalid %s responses',
    async (source, body) => {
      vi.mocked(ky.get).mockReturnValueOnce({
        json: async () => body,
      } as ReturnType<typeof ky.get>)
      await expect(fetchCurrentIP(source, signal)).rejects.toThrow()
    },
  )

  it.each([
    ['ip.sb', { ip, latitude: 0, longitude: 12 }],
    ['ipapi.is', { ip, lat: 0, lon: 12 }],
  ] as const)(
    'preserves %s coordinates for the globe',
    async (source, body) => {
      vi.mocked(ky.get).mockReturnValueOnce({
        json: async () => body,
      } as ReturnType<typeof ky.get>)
      expect(await fetchCurrentIP(source, signal)).toMatchObject({
        ip,
        latitude: 0,
        longitude: 12,
      })
    },
  )
})
