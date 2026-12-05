import type { ChartDataPoint } from '~/types'
import { describe, expect, it } from 'vitest'
import { getRealtimeChartData } from '../realtimeChartWindow'

describe('getRealtimeChartData', () => {
  it('shows a minute of zeros when there are no readings in the window', () => {
    for (const history of [
      [],
      [[9000, 1]],
      [[71_000, 2]],
    ] as ChartDataPoint[][]) {
      const data = getRealtimeChartData(history, 70_000)
      expect(data).toHaveLength(61)
      expect(data[0]).toEqual([10_000, 0])
      expect(data.at(-1)).toEqual([70_000, 0])
      expect(data.every(([, value]) => value === 0)).toBe(true)
    }
  })

  it('pads only the missing prefix and keeps actual sample times and values', () => {
    const history: ChartDataPoint[] = [
      [12_250, 10],
      [15_900, 0],
      [70_000, 8],
    ]
    expect(getRealtimeChartData(history, 70_000)).toEqual([
      [10_000, 0],
      [11_000, 0],
      [12_000, 0],
      ...history,
    ])
    expect(history).toHaveLength(3)
  })

  it('uses the preceding real sample where the left edge crosses the line', () => {
    const history: ChartDataPoint[] = [
      [7000, 1],
      [9500, 9],
      [10_500, 11],
      [70_000, 12],
    ]
    expect(getRealtimeChartData(history, 70_000)).toEqual(history.slice(1))
    expect(getRealtimeChartData(history, 70_500)).toEqual(history.slice(2))
  })

  it('keeps overlapping zero samples at the same times across slightly late refreshes', () => {
    const history: ChartDataPoint[] = [[15_400, 7]]
    const first = getRealtimeChartData(history, 70_013)
    const next = getRealtimeChartData(history, 71_039)
    expect(next[0]?.[0]).toBeLessThanOrEqual(11_039)
    expect(first.slice(1)).toEqual(next)
  })
})
