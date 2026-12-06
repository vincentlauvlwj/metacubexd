import type Highcharts from 'highcharts'
import type { ChartDataPoint } from '~/types'
import { CHART_MAX_XAXIS } from '~/constants'

export const REALTIME_WINDOW_MS = 60_000
export const REALTIME_UPDATE_MS = 1000
export const realtimeChartAnimation = {
  // Finish moving the SVG path before the next refresh.
  duration: REALTIME_UPDATE_MS - 50,
  easing: (progress: number) => progress,
}

export function appendChartSample(
  history: ChartDataPoint[],
  time: number,
  value: number,
) {
  history.push([time, value])
  const start = time - REALTIME_WINDOW_MS
  // Keep the point straddling the left edge, and the last 30 samples used
  // by the floating traffic indicator even when readings arrive slowly.
  let drop = 0
  while (
    history.length - drop > CHART_MAX_XAXIS &&
    history[drop + 1]![0] <= start
  ) {
    drop++
  }
  if (drop) history.splice(0, drop)
}

export function getRealtimeChartData(history: ChartDataPoint[], end: number) {
  const start = end - REALTIME_WINDOW_MS
  const samples = history.filter(([time]) => time >= start && time <= end)
  const first = samples[0]?.[0]
  if (first !== undefined) {
    if (first === start) return samples
    const previous = history.findLast(([time]) => time < start)
    if (previous) return [previous, ...samples]
  }

  const padding: ChartDataPoint[] = []
  // Stable timestamps let Highcharts match the same zero points on each redraw.
  const firstTick = Math.floor(start / REALTIME_UPDATE_MS) * REALTIME_UPDATE_MS
  for (
    let time = firstTick;
    time < (first ?? end);
    time += REALTIME_UPDATE_MS
  ) {
    padding.push([time, 0])
  }
  if (first === undefined) padding.push([end, 0])
  return padding.concat(samples)
}

export function updateRealtimeChartWindow(
  chart: Highcharts.Chart,
  history: ChartDataPoint[][],
  end: number,
) {
  chart.xAxis[0]?.setExtremes(end - REALTIME_WINDOW_MS, end, false)
  chart.series.forEach((series, index) => {
    series.setData(getRealtimeChartData(history[index] ?? [], end), false)
  })
  chart.redraw()
}
