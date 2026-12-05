import type { ChartDataPoint, MemoryData, TrafficData } from '~/types'
import { defineStore } from 'pinia'
import { appendChartSample } from '~/utils/realtimeChartWindow'

export const useGlobalStore = defineStore('global', () => {
  // Root element ref (for portal mounting, etc.)
  const rootElement = ref<HTMLElement | null>(null)

  // Traffic data
  const latestTraffic = ref<TrafficData | null>(null)

  // Memory data
  const latestMemory = ref<MemoryData | null>(null)

  // Chart history buffers, persisted across page navigation. Deliberately
  // NON-reactive: charts read these buffers on their own refresh cycle. Deep reactivity
  // here only cost CPU — proxying every [time, value] pair and re-running
  // consumer computeds — on each per-second push, for no rendering benefit.
  // markRaw keeps them raw even though Pinia exposes them through a reactive
  // store proxy (which would otherwise deep-proxy these arrays on access).
  const trafficChartHistory = markRaw<{
    download: ChartDataPoint[]
    upload: ChartDataPoint[]
  }>({
    download: [],
    upload: [],
  })

  const memoryChartHistory = markRaw<ChartDataPoint[]>([])

  // Connection count history for chart
  const connectionCountHistory = markRaw<ChartDataPoint[]>([])

  // Helper functions
  const setLatestTraffic = (data: TrafficData | null) => {
    latestTraffic.value = data
  }

  const setLatestMemory = (data: MemoryData | null) => {
    latestMemory.value = data
  }

  const addTrafficDataPoint = (
    time: number,
    download: number,
    upload: number,
  ) => {
    appendChartSample(trafficChartHistory.download, time, download)
    appendChartSample(trafficChartHistory.upload, time, upload)
  }

  const addMemoryDataPoint = (time: number, value: number) => {
    appendChartSample(memoryChartHistory, time, value)
  }

  const addConnectionCountDataPoint = (time: number, count: number) => {
    appendChartSample(connectionCountHistory, time, count)
  }

  const clearChartHistory = () => {
    trafficChartHistory.download.length = 0
    trafficChartHistory.upload.length = 0
    memoryChartHistory.length = 0
    connectionCountHistory.length = 0
  }

  return {
    rootElement,
    latestTraffic,
    latestMemory,
    trafficChartHistory,
    memoryChartHistory,
    connectionCountHistory,
    setLatestTraffic,
    setLatestMemory,
    addTrafficDataPoint,
    addMemoryDataPoint,
    addConnectionCountDataPoint,
    clearChartHistory,
  }
})
