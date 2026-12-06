import type { EarthRoute } from '../earth/types'
import { expect, it } from 'vitest'
import { createEarthRenderSnapshot } from '../earth/render-snapshot'

it('marks only the destination of a direct route for the direct endpoint palette', () => {
  const route: EarthRoute = {
    key: 'direct',
    direct: true,
    connections: 1,
    upload: 0,
    download: 0,
    topHosts: [],
    path: [
      {
        role: 'origin',
        ip: '192.0.2.1',
        latitude: 10,
        longitude: 20,
        city: 'A',
        country: 'XX',
      },
      {
        role: 'destination',
        ip: '192.0.2.2',
        latitude: 30,
        longitude: 40,
        city: 'B',
        country: 'YY',
      },
    ],
  }

  expect(createEarthRenderSnapshot([route]).endpoints).toMatchObject([
    { role: 'origin', direct: false },
    { role: 'destination', direct: true },
  ])
})
