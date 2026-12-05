import { createPinia, setActivePinia } from 'pinia'
import { expect, it } from 'vitest'
import { useGlobalStore } from '../global'

it('keeps a full minute of samples for each overview curve across navigation', () => {
  setActivePinia(createPinia())
  const store = useGlobalStore()

  for (let time = 0; time <= 120_000; time += 500) {
    store.addTrafficDataPoint(time, 10, 20)
    store.addConnectionCountDataPoint(time, 0)
    store.addMemoryDataPoint(time, 30)
  }

  for (const history of [
    store.trafficChartHistory.download,
    store.trafficChartHistory.upload,
    store.connectionCountHistory,
    store.memoryChartHistory,
  ]) {
    expect(history[0]?.[0]).toBe(60_000)
    expect(history.at(-1)?.[0]).toBe(120_000)
    expect(history).toHaveLength(121)
  }
})
