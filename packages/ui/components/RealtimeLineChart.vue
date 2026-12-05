<script setup lang="ts">
import type Highcharts from 'highcharts'
import type { ChartDataPoint } from '~/types'
import byteSize from 'byte-size'
import { loadHighcharts } from '~/composables/useHighcharts'
import { getChartThemeColors } from '~/utils'
import {
  getRealtimeChartData,
  REALTIME_UPDATE_MS,
  REALTIME_WINDOW_MS,
} from '~/utils/realtimeChartWindow'

interface SeriesConfig {
  name: string
  color?: string
}

interface Props {
  title: string
  seriesConfig: SeriesConfig[]
  isLoading?: boolean
  history: ChartDataPoint[][]
  windowEnd: number
  valueMode?: 'bytes' | 'number'
  /** Whether the values represent a rate (e.g. traffic in bytes/s) */
  isRate?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isLoading: false,
  valueMode: 'bytes',
  isRate: false,
})

// Format value based on mode
const formatValue = (value: number, withSuffix = false) => {
  if (props.valueMode === 'number') {
    return String(value)
  }
  return withSuffix && props.isRate
    ? `${byteSize(value).toString()}/s`
    : byteSize(value).toString()
}

const containerRef = ref<HTMLDivElement>()
let chart: Highcharts.Chart | undefined
let hc: typeof Highcharts | undefined
let resizeObserver: ResizeObserver | undefined

const configStore = useConfigStore()

function createChartOptions(): Highcharts.Options {
  const themeColors = getChartThemeColors()

  return {
    chart: {
      type: 'areaspline',
      animation: {
        // Let Highcharts finish the SVG path before the next sample starts.
        duration: REALTIME_UPDATE_MS - 50,
        easing: (progress: number) => progress,
      },
      backgroundColor: themeColors.backgroundColor,
    },
    credits: {
      enabled: false,
    },
    accessibility: {
      enabled: false,
    },
    title: {
      text: props.title,
      style: {
        color: themeColors.textColor,
      },
    },
    legend: {
      enabled: true,
      itemStyle: {
        color: themeColors.textColor,
      },
      itemHoverStyle: {
        color: themeColors.textColorHover,
      },
    },
    xAxis: {
      type: 'datetime',
      min: props.windowEnd - REALTIME_WINDOW_MS,
      max: props.windowEnd,
      minRange: 0,
      tickPixelInterval: 100,
      labels: {
        style: {
          color: themeColors.textColor,
        },
        format: '{value:%H:%M:%S}',
      },
      lineColor: themeColors.lineColor,
      tickColor: themeColors.tickColor,
    },
    yAxis: {
      title: {
        text: undefined,
      },
      labels: {
        style: {
          color: themeColors.textColor,
        },
        formatter() {
          return formatValue(this.value as number)
        },
      },
      gridLineColor: themeColors.gridLineColor,
      min: 0,
    },
    tooltip: {
      shared: true,
      formatter() {
        const timeStr = this.series.chart.time.dateFormat('%H:%M:%S', this.x)
        let html = `<b>${timeStr}</b><br/>`

        this.points?.forEach((point) => {
          html += `<span style="color:${point.color}">\u25CF</span> ${point.series.name}: <b>${formatValue(point.y as number, true)}</b><br/>`
        })

        return html
      },
    },
    plotOptions: {
      areaspline: {
        fillOpacity: 0.3,
        marker: {
          enabled: false,
        },
        lineWidth: 2,
        states: {
          hover: {
            lineWidth: 3,
          },
        },
        threshold: null,
      },
    },
    series: props.seriesConfig.map((config, index) => ({
      type: 'areaspline' as const,
      name: config.name,
      color:
        config.color ||
        themeColors.seriesColors[index] ||
        hc?.getOptions().colors?.[index] ||
        `hsl(${index * 120}, 70%, 50%)`,
      data: getRealtimeChartData(props.history[index] ?? [], props.windowEnd),
    })),
  }
}

watch(
  () => props.windowEnd,
  (end) => {
    if (!chart) return
    chart.xAxis[0]?.setExtremes(end - REALTIME_WINDOW_MS, end, false)
    chart.series.forEach((series, index) => {
      series.setData(
        getRealtimeChartData(props.history[index] ?? [], end),
        false,
      )
    })
    chart.redraw()
  },
)

onMounted(async () => {
  if (!containerRef.value) return

  hc = await loadHighcharts()
  // The component may have unmounted while Highcharts was loading.
  if (!containerRef.value) return

  chart = hc.chart(containerRef.value, createChartOptions())

  resizeObserver = new ResizeObserver(() => {
    if (chart && containerRef.value) {
      chart.setSize(
        containerRef.value.clientWidth,
        containerRef.value.clientHeight,
        true,
      )
    }
  })

  resizeObserver.observe(containerRef.value)
})

onUnmounted(() => {
  resizeObserver?.disconnect()
  chart?.destroy()
  // Null the ref so a queued requestAnimationFrame (theme watcher) can't call
  // .update() on a destroyed instance after the component unmounts.
  chart = undefined
})

// Update title when it changes
watch(
  () => props.title,
  (title) => {
    if (chart) {
      chart.setTitle({ text: title })
    }
  },
)

// Update series config when it changes (including colors for theme switching)
watch(
  () => props.seriesConfig,
  (seriesConfig) => {
    if (chart) {
      seriesConfig.forEach((config, index) => {
        if (chart!.series[index]) {
          chart!.series[index].update(
            { type: 'areaspline', name: config.name, color: config.color },
            false,
          )
        }
      })
      chart.redraw()
    }
  },
  { deep: true },
)

// Update theme colors when theme changes
watch(
  () => configStore.curTheme,
  () => {
    // Wait for DOM to update with new theme before getting CSS variables
    requestAnimationFrame(() => {
      if (chart) {
        const themeColors = getChartThemeColors()

        chart.update(
          {
            chart: {
              backgroundColor: themeColors.backgroundColor,
            },
            title: { style: { color: themeColors.textColor } },
            legend: {
              itemStyle: { color: themeColors.textColor },
              itemHoverStyle: { color: themeColors.textColorHover },
            },
            xAxis: {
              labels: { style: { color: themeColors.textColor } },
              lineColor: themeColors.lineColor,
              tickColor: themeColors.tickColor,
            },
            yAxis: {
              labels: { style: { color: themeColors.textColor } },
              gridLineColor: themeColors.gridLineColor,
            },
          },
          true,
          false,
          false,
        )
      }
    })
  },
)
</script>

<template>
  <div class="relative h-full w-full">
    <div
      v-if="isLoading"
      class="absolute inset-0 flex items-center justify-center"
    >
      <span
        class="inline-block h-10 w-10 bg-base-content [mask-size:contain] [mask-position:center] [mask-repeat:no-repeat]"
        :style="{
          maskImage: `url('data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Ccircle cx=%274%27 cy=%2712%27 r=%272%27 fill=%27currentColor%27%3E%3Canimate attributeName=%27opacity%27 dur=%270.75s%27 values=%271;0.5;1%27 repeatCount=%27indefinite%27 begin=%270%27/%3E%3C/circle%3E%3Ccircle cx=%2712%27 cy=%2712%27 r=%272%27 fill=%27currentColor%27%3E%3Canimate attributeName=%27opacity%27 dur=%270.75s%27 values=%271;0.5;1%27 repeatCount=%27indefinite%27 begin=%270.15s%27/%3E%3C/circle%3E%3Ccircle cx=%2720%27 cy=%2712%27 r=%272%27 fill=%27currentColor%27%3E%3Canimate attributeName=%27opacity%27 dur=%270.75s%27 values=%271;0.5;1%27 repeatCount=%27indefinite%27 begin=%270.3s%27/%3E%3C/circle%3E%3C/svg%3E')`,
          WebkitMaskImage: `url('data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Ccircle cx=%274%27 cy=%2712%27 r=%272%27 fill=%27currentColor%27%3E%3Canimate attributeName=%27opacity%27 dur=%270.75s%27 values=%271;0.5;1%27 repeatCount=%27indefinite%27 begin=%270%27/%3E%3C/circle%3E%3Ccircle cx=%2712%27 cy=%2712%27 r=%272%27 fill=%27currentColor%27%3E%3Canimate attributeName=%27opacity%27 dur=%270.75s%27 values=%271;0.5;1%27 repeatCount=%27indefinite%27 begin=%270.15s%27/%3E%3C/circle%3E%3Ccircle cx=%2720%27 cy=%2712%27 r=%272%27 fill=%27currentColor%27%3E%3Canimate attributeName=%27opacity%27 dur=%270.75s%27 values=%271;0.5;1%27 repeatCount=%27indefinite%27 begin=%270.3s%27/%3E%3C/circle%3E%3C/svg%3E')`,
        }"
      />
    </div>
    <div
      ref="containerRef"
      class="h-full w-full transition-opacity duration-200 ease-in-out"
      :class="{ 'opacity-0': isLoading }"
    />
  </div>
</template>
