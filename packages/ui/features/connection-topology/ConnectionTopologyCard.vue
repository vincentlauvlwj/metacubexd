<script setup lang="ts">
import type { Topology } from './topology'
import {
  IconMaximize,
  IconMinimize,
  IconNetwork,
  IconPlayerPause,
  IconPlayerPlay,
} from '@tabler/icons-vue'
import { useConnectionFilters } from '~/components/connections/useConnectionFilters'
import { buildTopology } from './topology'

const SankeyChart = defineAsyncComponent(() => import('./SankeyChart.vue'))
const { t } = useI18n()
const connections = useConnectionsStore()
const globalStore = useGlobalStore()
const config = useConfigStore()
const reverseDns = useReverseDns()
const { sourceLabel, filterConnections } = useConnectionFilters()
const applyFilter = useLocalStorage('topologyApplyConnectionFilter', true)
const paused = ref(false)
const inspecting = ref(false)
const expanded = ref(false)
const section = useTemplateRef('section')
const expandButton = useTemplateRef('expandButton')
const visible = useElementVisibility(section)

const topology = computed<Topology>((previous) => {
  if (paused.value || inspecting.value || (!visible.value && !expanded.value)) {
    return previous ?? { nodes: [], links: [] }
  }
  const active = connections.latestConnectionMsg?.connections ?? []
  const graph = buildTopology(
    applyFilter.value ? filterConnections(active) : active,
    (ip) => {
      const label = sourceLabel(ip)
      return config.resolveClientHostname && label === ip
        ? reverseDns.get(ip) || label
        : label
    },
  )
  // Traffic counters change every second even when the connection paths do not.
  if (
    previous &&
    graph.links.length === previous.links.length &&
    graph.links.every((link, i) => {
      const old = previous.links[i]!
      return (
        old.source === link.source &&
        old.target === link.target &&
        old.count === link.count
      )
    })
  )
    return previous
  return graph
})

const pauseLabel = computed(() =>
  t(paused.value ? 'topologyResume' : 'topologyPause'),
)
const expandLabel = computed(() =>
  t(expanded.value ? 'topologyCollapse' : 'topologyExpand'),
)
const buttonClass =
  'press-tactile grid size-8 cursor-pointer place-items-center rounded-md text-base-content/65 hover:bg-base-300 hover:text-base-content aria-pressed:bg-primary/12 aria-pressed:text-primary'
onKeyStroke('Escape', () => {
  expanded.value = false
})
watch(expanded, async () => {
  inspecting.value = false
  await nextTick()
  expandButton.value?.focus({ preventScroll: true })
})
</script>

<template>
  <section
    ref="section"
    class="min-w-0 rounded-xl border border-base-content/10 bg-base-200 p-4"
    :class="{ 'min-h-[28rem]': expanded }"
    :aria-label="expanded ? undefined : t('connectionTopology')"
  >
    <Teleport :to="globalStore.rootElement ?? 'body'" :disabled="!expanded">
      <div
        :class="
          expanded &&
          'fixed inset-0 z-[1000] flex flex-col overscroll-contain bg-base-200 p-4'
        "
        :aria-label="expanded ? t('connectionTopology') : undefined"
        :role="expanded ? 'region' : undefined"
      >
        <header class="flex flex-wrap items-center justify-between gap-2">
          <OverviewCardTitle
            :icon="IconNetwork"
            :title="t('connectionTopology')"
            style="--overview-icon-color: var(--color-accent)"
          />
          <div class="ms-auto flex items-center gap-1">
            <label
              class="me-1 flex cursor-pointer items-center gap-2 text-xs text-base-content/70"
              :title="t('applyConnectionFilter')"
            >
              <span class="hidden sm:inline">{{
                t('applyConnectionFilter')
              }}</span>
              <input
                v-model="applyFilter"
                type="checkbox"
                class="toggle toggle-primary toggle-xs"
                :aria-label="t('applyConnectionFilter')"
              />
            </label>
            <button
              type="button"
              :class="buttonClass"
              :title="pauseLabel"
              :aria-label="pauseLabel"
              :aria-pressed="paused"
              @click="paused = !paused"
            >
              <component
                :is="paused ? IconPlayerPlay : IconPlayerPause"
                :size="16"
                aria-hidden="true"
              />
            </button>
            <span
              class="mx-1 h-4 border-s border-base-content/15"
              aria-hidden="true"
            />
            <button
              ref="expandButton"
              type="button"
              :class="buttonClass"
              :title="expandLabel"
              :aria-label="expandLabel"
              :aria-pressed="expanded"
              @click="expanded = !expanded"
            >
              <component
                :is="expanded ? IconMinimize : IconMaximize"
                :size="16"
                aria-hidden="true"
              />
            </button>
          </div>
        </header>
        <div
          class="[container-type:size] relative mt-3 w-full overflow-hidden rounded-xl bg-base-100/50"
          :class="expanded ? 'min-h-0 flex-1' : 'h-96'"
        >
          <SankeyChart
            v-if="topology.nodes.length"
            :topology="topology"
            :expanded="expanded"
            class="h-full w-full"
            :class="{ 'expanded-chart': expanded }"
            @inspect="inspecting = $event"
          />
          <p
            v-else
            class="grid h-full place-items-center text-sm text-base-content/55"
          >
            {{ t('noData') }}
          </p>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
@media (max-width: 767px) and (orientation: portrait) {
  .expanded-chart {
    position: absolute;
    inset: 50% auto auto 50%;
    width: 100cqh;
    height: 100cqw;
    transform: translate(-50%, -50%) rotate(90deg);
  }
}
</style>
