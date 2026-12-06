<script setup lang="ts">
import type Highcharts from 'highcharts'
import {
  IconArrowDownRight,
  IconArrowsUpDown,
  IconArrowUpRight,
  IconChartBarPopular,
  IconChevronDown,
  IconCloud,
  IconCpu,
  IconNetwork,
  IconPlugConnected,
  IconServer,
} from '@tabler/icons-vue'
import byteSize from 'byte-size'
import CurrentIPCard from '~/features/current-ip/CurrentIPCard.vue'
import GlobalConnectionsCard from '~/features/global-connections/GlobalConnectionsCard.vue'
import { getChartThemeColors } from '~/utils'
import { REALTIME_UPDATE_MS } from '~/utils/realtimeChartWindow'

const { t } = useI18n()

useHead({ title: computed(() => t('overview')) })
const globalStore = useGlobalStore()
const connectionsStore = useConnectionsStore()
const endpointStore = useEndpointStore()
const configStore = useConfigStore()
const proxiesStore = useProxiesStore()

const formatBytes = (bytes: number) => byteSize(bytes).toString()

// Ensure proxy data is available for isProxyGroup filtering in top proxies chart
onMounted(() => {
  if (proxiesStore.proxies.length === 0) {
    proxiesStore.fetchProxies()
  }
})

// Reactive theme colors - recomputes when theme changes
const themeColors = computed(() => {
  // Access curTheme to create reactive dependency
  void configStore.curTheme
  return getChartThemeColors('download')
})

const chartWindowEnd = useTimestamp({
  scheduler: (tick) => useIntervalFn(tick, REALTIME_UPDATE_MS),
})

// Traffic chart config
const trafficSeriesConfig = computed(() => [
  { name: t('down'), color: themeColors.value.seriesColors[0] },
  { name: t('up'), color: themeColors.value.seriesColors[1] },
])

const trafficHistory = [
  globalStore.trafficChartHistory.download,
  globalStore.trafficChartHistory.upload,
]

// Memory chart config
const memorySeriesConfig = computed(() => [
  { name: t('memory'), color: themeColors.value.seriesColors[2] },
])

const memoryHistory = [globalStore.memoryChartHistory]

// Connections count chart config
const connectionsSeriesConfig = computed(() => [
  { name: t('activeConnections'), color: themeColors.value.seriesColors[3] },
])

const connectionsHistory = [globalStore.connectionCountHistory]

// Top proxies bar chart options
const topProxiesChartOptions = computed<Highcharts.Options>(() => {
  const speedByName = connectionsStore.speedGroupByName

  // Pin DIRECT above the five fastest proxy nodes, even when idle.
  const sortedProxies = Object.entries(speedByName)
    .filter(([name]) => name !== 'DIRECT' && !proxiesStore.isProxyGroup(name))
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
  sortedProxies.unshift(['DIRECT', speedByName.DIRECT ?? 0])

  const categories = sortedProxies.map(([name]) => name)
  const data = sortedProxies.map(([, speed]) => speed)

  return {
    chart: {
      type: 'bar',
      backgroundColor: themeColors.value.backgroundColor,
      animation: false,
    },
    credits: {
      enabled: false,
    },
    accessibility: {
      enabled: false,
    },
    title: { text: '' },
    xAxis: {
      categories,
      labels: {
        style: {
          color: themeColors.value.textColor,
        },
      },
      lineColor: themeColors.value.lineColor,
    },
    yAxis: {
      title: {
        text: undefined,
      },
      labels: {
        style: {
          color: themeColors.value.textColor,
        },
        formatter() {
          return `${byteSize(this.value as number).toString()}/s`
        },
      },
      gridLineColor: themeColors.value.gridLineColor,
      min: 0,
    },
    tooltip: {
      formatter() {
        const categoryName = categories[this.x as number] || this.x
        return `<b>${categoryName}</b><br/>${byteSize(this.y as number).toString()}/s`
      },
    },
    legend: {
      enabled: false,
    },
    plotOptions: {
      bar: {
        borderColor: 'var(--color-base-200)',
        dataLabels: {
          enabled: false,
        },
        animation: false,
      },
    },
    series: [
      {
        type: 'bar',
        name: t('traffic'),
        data,
        color: `var(--chart-top-proxies, ${themeColors.value.seriesColors[0]})`,
      },
    ],
  }
})
</script>

<template>
  <div class="flex h-full flex-col gap-4 overflow-x-hidden overflow-y-auto p-2">
    <!-- Endpoint Info -->
    <div
      v-if="endpointStore.currentEndpoint?.url"
      class="animate-fade-slide-in flex items-center justify-center gap-2 rounded-lg border border-primary/15 bg-primary/8 px-4 py-3"
    >
      <IconServer :size="18" class="text-primary" />
      <span class="text-sm text-base-content/60">{{ t('connectedTo') }}:</span>
      <span class="font-mono text-sm font-medium text-base-content">{{
        endpointStore.currentEndpoint?.url
      }}</span>
    </div>

    <!-- First-run nudge: shown only when the agent is present and no base
         profile exists yet (self-gating; nothing in web mode). -->
    <OnboardingEmptyState context="overview" />

    <!-- Stats Grid -->
    <div class="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      <div
        class="overview-stat-card animate-fade-slide-in flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-base-content/10 bg-base-200 p-4 transition-all duration-200 [animation-delay:0ms] hover:z-10 hover:-translate-y-0.5 hover:border-base-content/20"
        style="--overview-icon-color: var(--chart-upload)"
      >
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.625rem] bg-success/15 text-success"
        >
          <IconArrowUpRight :size="20" />
        </div>
        <div class="flex w-full min-w-0 flex-col gap-0.5 overflow-hidden">
          <span class="text-xs leading-tight break-words text-base-content/60">
            {{ t('upload') }}
          </span>
          <span
            class="text-base font-semibold whitespace-nowrap text-base-content tabular-nums"
          >
            {{ formatBytes(globalStore.latestTraffic?.up || 0) }}/s
          </span>
        </div>
      </div>

      <div
        class="overview-stat-card animate-fade-slide-in flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-base-content/10 bg-base-200 p-4 transition-all duration-200 [animation-delay:50ms] hover:z-10 hover:-translate-y-0.5 hover:border-base-content/20"
        style="--overview-icon-color: var(--chart-download)"
      >
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.625rem] bg-info/15 text-info"
        >
          <IconArrowDownRight :size="20" />
        </div>
        <div class="flex w-full min-w-0 flex-col gap-0.5 overflow-hidden">
          <span class="text-xs leading-tight break-words text-base-content/60">
            {{ t('download') }}
          </span>
          <span
            class="text-base font-semibold whitespace-nowrap text-base-content tabular-nums"
          >
            {{ formatBytes(globalStore.latestTraffic?.down || 0) }}/s
          </span>
        </div>
      </div>

      <div
        class="overview-stat-card animate-fade-slide-in flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-base-content/10 bg-base-200 p-4 transition-all duration-200 [animation-delay:100ms] hover:z-10 hover:-translate-y-0.5 hover:border-base-content/20"
        style="--overview-icon-color: var(--chart-upload)"
      >
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.625rem] bg-secondary/15 text-secondary"
        >
          <IconCloud :size="20" />
        </div>
        <div class="flex w-full min-w-0 flex-col gap-0.5 overflow-hidden">
          <span class="text-xs leading-tight break-words text-base-content/60">
            {{ t('uploadTotal') }}
          </span>
          <span
            class="text-base font-semibold whitespace-nowrap text-base-content tabular-nums"
          >
            {{
              formatBytes(
                connectionsStore.latestConnectionMsg?.uploadTotal || 0,
              )
            }}
          </span>
        </div>
      </div>

      <div
        class="overview-stat-card animate-fade-slide-in flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-base-content/10 bg-base-200 p-4 transition-all duration-200 [animation-delay:150ms] hover:z-10 hover:-translate-y-0.5 hover:border-base-content/20"
        style="--overview-icon-color: var(--chart-download)"
      >
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.625rem] bg-secondary/15 text-secondary"
        >
          <IconCloud :size="20" />
        </div>
        <div class="flex w-full min-w-0 flex-col gap-0.5 overflow-hidden">
          <span class="text-xs leading-tight break-words text-base-content/60">
            {{ t('downloadTotal') }}
          </span>
          <span
            class="text-base font-semibold whitespace-nowrap text-base-content tabular-nums"
          >
            {{
              formatBytes(
                connectionsStore.latestConnectionMsg?.downloadTotal || 0,
              )
            }}
          </span>
        </div>
      </div>

      <div
        class="overview-stat-card animate-fade-slide-in flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-base-content/10 bg-base-200 p-4 transition-all duration-200 [animation-delay:200ms] hover:z-10 hover:-translate-y-0.5 hover:border-base-content/20"
        style="--overview-icon-color: var(--chart-connections)"
      >
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.625rem] bg-warning/15 text-warning"
        >
          <IconPlugConnected :size="20" />
        </div>
        <div class="flex w-full min-w-0 flex-col gap-0.5 overflow-hidden">
          <span class="text-xs leading-tight break-words text-base-content/60">
            {{ t('activeConnections') }}
          </span>
          <span
            class="text-base font-semibold whitespace-nowrap text-base-content tabular-nums"
          >
            {{ connectionsStore.latestConnectionMsg?.connections?.length || 0 }}
          </span>
        </div>
      </div>

      <div
        class="overview-stat-card animate-fade-slide-in flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-base-content/10 bg-base-200 p-4 transition-all duration-200 [animation-delay:250ms] hover:z-10 hover:-translate-y-0.5 hover:border-base-content/20"
        style="--overview-icon-color: var(--chart-memory)"
      >
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.625rem] bg-error/15 text-error"
        >
          <IconCpu :size="20" />
        </div>
        <div class="flex w-full min-w-0 flex-col gap-0.5 overflow-hidden">
          <span class="text-xs leading-tight break-words text-base-content/60">
            {{ t('memoryUsage') }}
          </span>
          <span
            class="text-base font-semibold whitespace-nowrap text-base-content tabular-nums"
          >
            {{ formatBytes(globalStore.latestMemory?.inuse || 0) }}
          </span>
        </div>
      </div>
    </div>

    <!-- The latency and current IP cards size the chart rows. -->
    <div
      class="grid min-w-0 shrink-0 auto-rows-fr grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3"
    >
      <OverviewChartCard
        :icon="IconArrowsUpDown"
        :title="t('traffic')"
        style="--overview-icon-color: var(--chart-download)"
        class="gap-2 [animation-delay:350ms] sm:gap-3"
      >
        <RealtimeLineChart
          :series-config="trafficSeriesConfig"
          :history="trafficHistory"
          :window-end="chartWindowEnd"
          is-rate
        />
      </OverviewChartCard>

      <OverviewChartCard
        :icon="IconPlugConnected"
        :title="t('connectionsChart')"
        style="--overview-icon-color: var(--chart-connections)"
        class="gap-2 [animation-delay:400ms] sm:gap-3"
      >
        <RealtimeLineChart
          :series-config="connectionsSeriesConfig"
          :history="connectionsHistory"
          :window-end="chartWindowEnd"
          value-mode="number"
        />
      </OverviewChartCard>

      <OverviewChartCard
        :icon="IconCpu"
        :title="t('memory')"
        style="--overview-icon-color: var(--chart-memory)"
        class="gap-2 [animation-delay:450ms] sm:gap-3"
      >
        <RealtimeLineChart
          :series-config="memorySeriesConfig"
          :history="memoryHistory"
          :window-end="chartWindowEnd"
        />
      </OverviewChartCard>

      <OverviewChartCard
        :icon="IconChartBarPopular"
        :title="t('topProxies')"
        style="--overview-icon-color: var(--chart-top-proxies)"
        class="[animation-delay:500ms]"
      >
        <HighchartsAutoSize
          :options="topProxiesChartOptions"
          :is-loading="!connectionsStore.latestConnectionMsg"
        />
      </OverviewChartCard>

      <LatencyCard
        class="min-w-0"
        style="--overview-icon-color: var(--color-green-600)"
      />

      <CurrentIPCard
        class="min-w-0"
        style="--overview-icon-color: var(--icon-ip)"
      />
    </div>

    <GlobalConnectionsCard />

    <!-- Network Topology -->
    <div class="rounded-xl border border-base-content/10 bg-base-200 p-4">
      <div
        class="flex cursor-pointer items-center justify-between"
        @click="
          configStore.showNetworkTopology = !configStore.showNetworkTopology
        "
      >
        <OverviewCardTitle
          :icon="IconNetwork"
          :title="t('networkTopology')"
          style="--overview-icon-color: var(--color-accent)"
        />
        <button
          class="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-base-content transition-colors duration-200 hover:bg-base-content/10"
        >
          <IconChevronDown
            :size="20"
            class="transition-transform duration-300"
            :class="{ 'rotate-180': configStore.showNetworkTopology }"
          />
        </button>
      </div>
      <NetworkTopology v-if="configStore.showNetworkTopology" class="mt-4" />
    </div>
  </div>
</template>

<style>
@keyframes fade-slide-in {
  from {
    opacity: 0;
    transform: translateY(14px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.animate-fade-slide-in {
  animation: fade-slide-in 380ms var(--ease-snappy) backwards;
}

/* Overview stat cards — unify with motion system */
.overview-stat-card {
  position: relative;
  transition:
    transform var(--dur-base) var(--ease-spring),
    box-shadow var(--dur-base) var(--ease-soft),
    border-color var(--dur-base) var(--ease-soft);
  box-shadow: var(--inner-highlight);
}
.overview-stat-card:hover {
  transform: translateY(-3px);
  box-shadow: var(--lift-2), var(--inner-highlight);
}
.overview-stat-card:active {
  transform: translateY(-1px) scale(0.99);
  transition-duration: var(--dur-instant);
  transition-timing-function: var(--ease-press);
}

/* Icon container inside stat cards lifts slightly on card hover */
.overview-stat-card > div:first-child {
  transition: transform var(--dur-base) var(--ease-spring);
}
.overview-stat-card:hover > div:first-child {
  transform: scale(1.08) rotate(-3deg);
}
</style>
