import { describe, expect, it } from 'vitest'
import { createRouteArc } from '../earth/projection'

describe('connection route projection', () => {
  it('keeps a route crossing the date line near a Pacific-centered map origin', () => {
    const points = createRouteArc(
      { latitude: 0, longitude: 170 },
      { latitude: 0, longitude: -170 },
      { projection: '2d', centerLongitude: 180 },
    )

    expect(points[0]!.x).toBeCloseTo(-1 / 9)
    expect(points.at(-1)!.x).toBeCloseTo(1 / 9)
    expect(
      points.every((point) => Math.abs(point.x) < 0.12 && point.z > 0),
    ).toBe(true)
  })

  it('keeps the endpoints of an antipodal globe route on the surface and the arc above it', () => {
    const points = createRouteArc(
      { latitude: 0, longitude: 0 },
      { latitude: 0, longitude: 180 },
      { projection: '3d', centerLongitude: 0 },
    )

    expect(points[0]!.x).toBeCloseTo(1)
    expect(points.at(-1)!.x).toBeCloseTo(-1)
    expect(points.slice(1, -1).every((point) => point.length() > 1)).toBe(true)
  })
})
