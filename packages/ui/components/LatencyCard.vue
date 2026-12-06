<script setup lang="ts">
import { IconActivity, IconRefresh } from '@tabler/icons-vue'
import { useLatencyTest } from '~/composables/useLatencyTest'
import { getLatencyClassName } from '~/utils'

const { t } = useI18n()
const configStore = useConfigStore()

const { allResults, isTestingAll, testAllLatencies, averageLatency } =
  useLatencyTest()

// Test latencies on mount
onMounted(() => {
  testAllLatencies()
})

function getLatencyColor(latency: number | null | undefined) {
  const thresholds = configStore.latencyQualityMap
  return getLatencyClassName(latency ?? thresholds.NOT_CONNECTED, thresholds)
}

function getLatencyBarWidth(latency: number | null | undefined) {
  if (latency === null || latency === undefined) return '0%'
  // Max width at 500ms
  const percentage = Math.min((latency / 500) * 100, 100)

  return `${percentage}%`
}
</script>

<template>
  <div class="rounded-xl border border-base-content/10 bg-base-200 p-4">
    <div class="mb-3 flex items-center justify-between gap-2">
      <OverviewCardTitle :icon="IconActivity" :title="t('networkLatency')" />
      <div class="flex items-center gap-2">
        <span
          v-if="averageLatency !== null"
          class="rounded-md bg-current/15 px-2 py-1 text-xs font-semibold"
          :class="getLatencyColor(averageLatency)"
        >
          {{ t('average') }}: {{ averageLatency }}ms
        </span>
        <button
          class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-base-content/10 bg-transparent text-base-content/60 transition-all duration-200 hover:bg-base-300 hover:text-base-content disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="isTestingAll"
          @click="testAllLatencies"
        >
          <IconRefresh
            :size="16"
            :class="{
              'animate-spin [animation-direction:reverse]': isTestingAll,
            }"
          />
        </button>
      </div>
    </div>

    <div class="flex flex-col gap-3">
      <div
        v-for="item in allResults"
        :key="item.url"
        class="flex items-center gap-3"
        :class="getLatencyColor(item.result?.latency)"
      >
        <span
          class="w-20 shrink-0 overflow-hidden text-sm text-ellipsis whitespace-nowrap text-base-content"
        >
          {{ item.name }}
        </span>
        <div class="h-2 flex-1 overflow-hidden rounded-full bg-base-content/10">
          <div
            class="h-full rounded-full bg-current transition-[width] duration-500 ease-out"
            :style="{ width: getLatencyBarWidth(item.result?.latency) }"
          />
        </div>
        <span class="w-16 shrink-0 text-right font-mono text-sm">
          <span
            v-if="item.result?.status === 'pending'"
            class="inline-block h-3 w-3 animate-spin rounded-full border-2 border-base-content/20 border-t-primary"
          />
          <span v-else-if="item.result?.status === 'success'">
            {{ item.result.latency }}ms
          </span>
          <span v-else-if="item.result?.status === 'error'">
            {{ t('timeout') }}
          </span>
          <span v-else class="text-base-content/40">-</span>
        </span>
      </div>
    </div>
  </div>
</template>
