<script setup lang="ts">
import type Highcharts from 'highcharts'
import { loadHighcharts } from '~/composables/useHighcharts'
import { getChartThemeColors } from '~/utils'
import {
  getRealtimeChartData,
  REALTIME_UPDATE_MS,
  REALTIME_WINDOW_MS,
  realtimeChartAnimation,
  updateRealtimeChartWindow,
} from '~/utils/realtimeChartWindow'

const { trafficChartHistory } = useGlobalStore()
const history = [trafficChartHistory.upload, trafficChartHistory.download]
const container = ref<HTMLDivElement>()
const visible = useElementVisibility(container)
const documentVisibility = useDocumentVisibility()
let chart: Highcharts.Chart | undefined

onMounted(async () => {
  const hc = await loadHighcharts()
  if (!container.value) return

  const end = Date.now()
  const { seriesColors } = getChartThemeColors()
  chart = hc.chart(container.value, {
    chart: {
      backgroundColor: 'transparent',
      margin: 0,
      spacing: [0, 0, 0, 0],
      animation: realtimeChartAnimation,
    },
    credits: { enabled: false },
    accessibility: { enabled: false },
    title: { text: undefined },
    legend: { enabled: false },
    xAxis: {
      type: 'datetime',
      visible: false,
      min: end - REALTIME_WINDOW_MS,
      max: end,
      minRange: 0,
    },
    yAxis: { visible: false, min: 0 },
    tooltip: { enabled: false },
    plotOptions: {
      areaspline: {
        lineWidth: 1.5,
        marker: { enabled: false },
        fillOpacity: 0.2,
        animation: false,
      },
    },
    series: history.map((samples, index) => ({
      type: 'areaspline' as const,
      name: index === 0 ? 'Upload' : 'Download',
      color: seriesColors[index],
      data: getRealtimeChartData(samples, end),
    })),
  })
})

useIntervalFn(() => {
  if (chart && visible.value && documentVisibility.value === 'visible') {
    updateRealtimeChartWindow(chart, history, Date.now())
  }
}, REALTIME_UPDATE_MS)

onBeforeUnmount(() => chart?.destroy())
</script>

<template>
  <div ref="container" class="h-10 w-full" />
</template>
