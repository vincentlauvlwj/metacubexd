<script setup lang="ts">
import type { CSSProperties } from 'vue'
import type { EarthProjection } from './earth/projection'
import type { EarthRenderer, EarthVisualMode } from './earth/renderer-types'
import type { EarthEndpointInfo, EarthLocationHint } from './earth/types'
import type { Connection } from '~/types'
import { IconRefresh, IconWorld } from '@tabler/icons-vue'
import { useLocalStorage, useMediaQuery } from '@vueuse/core'
import { currentIPProviders } from '~/features/current-ip/providers'
import { useCurrentIP } from '~/features/current-ip/useCurrentIP'
import { formatBytes } from '~/utils'
import { ENDPOINT_PALETTE } from './earth/palette'
import { buildEarthRoutes, createEarthConnectionSnapshot } from './earth/routes'
import GlobeToolbar from './GlobeToolbar.vue'
import { useGlobeDatabase } from './useGlobeDatabase'
import { useGlobeDNS } from './useGlobeDNS'

const { t, locale } = useI18n()
const configStore = useConfigStore()
const connectionsStore = useConnectionsStore()
const proxiesStore = useProxiesStore()
const projection = useLocalStorage<EarthProjection>('earthProjection', '3d')
const visualMode = useLocalStorage<EarthVisualMode>('earthVisualMode', 'flat')
const {
  provider: originProvider,
  info: origin,
  failed: originFailed,
  refresh: refreshOrigin,
} = useCurrentIP('earthIPInfoAPI', 'ip.sb')
const flatLook = computed(
  () => projection.value === '2d' || visualMode.value === 'flat',
)
const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
const canvasRef = ref<HTMLElement>()
const renderer = shallowRef<EarthRenderer>()
const rendererFailed = ref(false)
const showCityLabels = ref(true)
const rotationPaused = ref(false)
const expanded = ref(false)
const zoomHintVisible = ref(false)
const zoomKey =
  import.meta.client && /Mac|iPhone|iPad|iPod/i.test(navigator.platform)
    ? '⌘'
    : 'Ctrl'
const hoveredEndpoint = shallowRef<EarthEndpointInfo | null>(null)
const tooltipPosition = ref({ x: 0, y: 0 })
const snapshot = createEarthConnectionSnapshot()
const activeConnections = shallowRef<Connection[]>([])
const routeCount = ref(0)
const routesLoading = ref(false)
const database = useGlobeDatabase()
const { status: databaseStatus, recoveredCorruptCache } = database
const dns = useGlobeDNS(scheduleRouteRefresh)
let disposed = false
let epoch = 0
let refreshTimer: ReturnType<typeof setTimeout> | undefined
let refreshRunning = false
let refreshQueued = false
let zoomHintTimer: ReturnType<typeof setTimeout> | undefined

const downloadProgress = computed(() =>
  Math.min(100, (database.received.value / database.total.value) * 100),
)
const downloadProgressLabel = computed(
  () =>
    `${formatBytes(database.received.value)} / ${formatBytes(
      database.total.value,
    )}`,
)
const databaseErrorMessage = computed(() =>
  t(`earthDatabaseError_${database.error.value ?? 'unknown'}`),
)
const showNoData = computed(
  () =>
    !!renderer.value &&
    !!origin.value &&
    databaseStatus.value === 'ready' &&
    !routesLoading.value &&
    !routeCount.value,
)
const legendItems = computed(() => [
  { color: ENDPOINT_PALETTE.origin, label: t('earthRole_origin') },
  { color: ENDPOINT_PALETTE.destination, label: t('earthLegendProxied') },
  { color: ENDPOINT_PALETTE.direct, label: t('direct') },
])
const tooltipStyle = computed<CSSProperties>(() => ({
  left: `${Math.max(
    4,
    Math.min(window.innerWidth - 260, tooltipPosition.value.x + 12),
  )}px`,
  top: `${Math.max(
    4,
    Math.min(window.innerHeight - 200, tooltipPosition.value.y + 12),
  )}px`,
}))

function clearRoutes() {
  epoch++
  hoveredEndpoint.value = null
  routeCount.value = 0
  renderer.value?.setRoutes([])
}

function isDirect(connection: Connection) {
  const outbound = connection.chains?.[0]
  return (
    !!outbound &&
    (proxiesStore.getNode(outbound)?.type ?? outbound).toLowerCase() ===
      'direct'
  )
}

async function refreshRoutes() {
  if (refreshRunning) {
    refreshQueued = true
    return
  }
  if (
    disposed ||
    !renderer.value ||
    !origin.value ||
    databaseStatus.value !== 'ready' ||
    !activeConnections.value.length
  )
    return

  refreshRunning = true
  routesLoading.value = true
  const generation = epoch
  const hint: EarthLocationHint = {
    latitude: origin.value.latitude ?? null,
    longitude: origin.value.longitude ?? null,
    city: origin.value.city ?? '',
    country: origin.value.country ?? '',
  }
  try {
    const result = await buildEarthRoutes(
      activeConnections.value,
      origin.value.ip,
      locale.value,
      database.lookup,
      isDirect,
      hint,
      dns.resolve,
    )
    if (disposed || generation !== epoch) return
    routeCount.value = result.routes.length
    if (result.origin) renderer.value.setInitialLocation(result.origin)
    renderer.value.setRoutes(result.routes)
  } catch {
    if (!disposed && generation === epoch) clearRoutes()
  } finally {
    refreshRunning = false
    routesLoading.value = false
    if (refreshQueued) {
      refreshQueued = false
      scheduleRouteRefresh()
    }
  }
}

function scheduleRouteRefresh() {
  if (disposed || refreshTimer !== undefined) return
  refreshTimer = setTimeout(() => {
    refreshTimer = undefined
    void refreshRoutes()
  }, 100)
}

watch(
  () => connectionsStore.latestConnectionMsg,
  (message) => {
    activeConnections.value = snapshot.update(message?.connections ?? [])
    if (!activeConnections.value.length) clearRoutes()
    else scheduleRouteRefresh()
  },
  { immediate: true },
)

watch(databaseStatus, (status) => {
  if (status === 'ready') scheduleRouteRefresh()
  else clearRoutes()
})
watch(locale, () => {
  clearRoutes()
  scheduleRouteRefresh()
})

watch(origin, (info) => {
  clearRoutes()
  if (info) scheduleRouteRefresh()
})

function getColorScheme() {
  return getComputedStyle(document.documentElement).colorScheme.includes(
    'light',
  )
    ? 'light'
    : 'dark'
}
watch(
  () => configStore.curTheme,
  () => renderer.value?.setColorScheme(getColorScheme()),
  { flush: 'post' },
)
watch(reducedMotion, (reduced) => renderer.value?.setReducedMotion(reduced))
watch(projection, (value) => renderer.value?.setProjection(value))
watch(visualMode, (value) => renderer.value?.setVisualMode(value))
watch(rotationPaused, (value) => renderer.value?.setAutoRotation(!value))
watch(showCityLabels, (value) => renderer.value?.setCityLabelsVisible(value))

function handleWheelCapture(event: WheelEvent) {
  if (!renderer.value || expanded.value) return
  if (zoomHintTimer !== undefined) clearTimeout(zoomHintTimer)
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault()
    zoomHintVisible.value = false
  } else {
    // Leave normal page scrolling intact while OrbitControls is embedded.
    event.stopPropagation()
    zoomHintVisible.value = true
    zoomHintTimer = setTimeout(() => {
      zoomHintVisible.value = false
    }, 1200)
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') expanded.value = false
}

async function initializeRenderer() {
  rendererFailed.value = false
  try {
    const { createEarthRenderer } = await import('./earth/earth-renderer')
    if (disposed || !canvasRef.value) return
    const created = await createEarthRenderer(canvasRef.value, {
      projection: projection.value,
      visualMode: visualMode.value,
      colorScheme: getColorScheme(),
      reducedMotion: reducedMotion.value,
      onEndpointHover(info, x, y) {
        hoveredEndpoint.value = info
        if (x !== undefined && y !== undefined) tooltipPosition.value = { x, y }
      },
    })
    if (disposed) {
      created.dispose()
      return
    }
    renderer.value = created
    // The settings controls stay interactive while the GPU backend initializes.
    created.setProjection(projection.value)
    created.setVisualMode(visualMode.value)
    created.setColorScheme(getColorScheme())
    created.setReducedMotion(reducedMotion.value)
    created.setCityLabelsVisible(showCityLabels.value)
    created.setAutoRotation(!rotationPaused.value)
    scheduleRouteRefresh()
  } catch {
    if (!disposed) {
      canvasRef.value?.replaceChildren()
      rendererFailed.value = true
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  database.initialize()
  void initializeRenderer()
})

onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('keydown', handleKeydown)
  clearTimeout(zoomHintTimer)
  clearTimeout(refreshTimer)
  dns.dispose()
  database.dispose()
  snapshot.reset()
  renderer.value?.dispose()
  renderer.value = undefined
})
</script>

<template>
  <Teleport to="body" :disabled="!expanded">
    <div
      :class="
        expanded
          ? 'fixed inset-0 z-[1000] flex flex-col bg-base-200 p-3 sm:p-5'
          : 'min-w-0'
      "
    >
      <header class="flex items-center justify-between gap-2">
        <OverviewCardTitle
          :icon="IconWorld"
          :title="t('earthGlobeTitle')"
          class="max-w-[45%] shrink-0"
        />
        <GlobeToolbar
          v-model:projection="projection"
          v-model:visual-mode="visualMode"
          v-model:city-labels="showCityLabels"
          v-model:rotation-paused="rotationPaused"
          v-model:expanded="expanded"
        />
      </header>

      <div
        id="global-connections-map"
        class="relative mt-3 w-full overflow-hidden rounded-xl"
        :class="[
          expanded ? 'min-h-0 flex-1' : 'h-96',
          flatLook ? 'bg-base-200/30' : 'bg-black',
        ]"
      >
        <div
          ref="canvasRef"
          class="absolute inset-0 touch-none"
          @wheel.capture="handleWheelCapture"
          @touchstart.stop
          @touchmove.stop.prevent
          @touchend.stop
          @touchcancel.stop
        />

        <div
          class="pointer-events-none absolute top-2 right-2 left-2 flex flex-wrap gap-1.5 text-xs"
        >
          <select
            v-model="originProvider"
            class="pointer-events-auto select h-8 w-28 rounded-lg border-0 bg-base-100/90 shadow select-sm"
            :aria-label="t('earthOriginAPI')"
            :title="t('earthOriginAPI')"
          >
            <option
              v-for="provider in currentIPProviders"
              :key="provider"
              :value="provider"
            >
              {{ provider }}
            </option>
          </select>
          <div
            class="pointer-events-auto flex min-h-8 max-w-full items-center gap-1.5 rounded-lg bg-base-100/75 px-2 shadow backdrop-blur-md"
          >
            <span class="text-base-content/60">{{ t('earthLocalIP') }}</span>
            <bdi dir="ltr" class="min-w-0 font-mono break-all">{{
              origin?.ip ?? (originFailed ? '—' : '…')
            }}</bdi>
          </div>

          <button
            v-if="originFailed"
            class="btn pointer-events-auto btn-square btn-sm"
            :aria-label="t('retry')"
            @click="refreshOrigin()"
          >
            <IconRefresh class="h-4 w-4" />
          </button>
        </div>

        <div
          class="pointer-events-none absolute right-2 bottom-2 left-2 flex items-end justify-between gap-2"
        >
          <div
            class="pointer-events-auto flex flex-col items-start gap-0.5 text-[10px]"
            :class="flatLook ? 'text-base-content/55' : 'text-white/65'"
          >
            <a
              class="hover:underline"
              :class="flatLook ? 'hover:text-base-content' : 'hover:text-white'"
              href="https://db-ip.com/db/lite.php"
              target="_blank"
              rel="noopener noreferrer"
            >
              DB-IP City Lite
            </a>
            <a
              class="hover:underline"
              :class="flatLook ? 'hover:text-base-content' : 'hover:text-white'"
              href="https://www.solarsystemscope.com/textures/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Solar System Scope · CC BY 4.0
            </a>
          </div>

          <ul
            class="flex flex-wrap justify-end gap-x-2.5 gap-y-1 rounded-lg bg-base-100/75 px-2 py-1.5 text-[10px] shadow backdrop-blur-md"
            :aria-label="t('earthLegend')"
          >
            <li
              v-for="item in legendItems"
              :key="item.label"
              class="flex items-center gap-1"
            >
              <span
                class="h-2 w-2 shrink-0 rounded-full ring-1 ring-base-content/20"
                :style="{ backgroundColor: item.color }"
              />
              <span class="whitespace-nowrap text-base-content/70">{{
                item.label
              }}</span>
            </li>
          </ul>
        </div>

        <div
          v-if="rendererFailed"
          class="pointer-events-none absolute inset-0 flex items-center justify-center p-4"
        >
          <div
            class="max-w-sm rounded-xl bg-base-100/90 p-4 text-center text-sm shadow-xl backdrop-blur-md"
          >
            <div class="text-error">{{ t('earthRendererError') }}</div>
            <button
              class="btn pointer-events-auto mt-3 btn-sm"
              @click="initializeRenderer"
            >
              {{ t('retry') }}
            </button>
          </div>
        </div>

        <div
          v-else-if="
            databaseStatus === 'checking' || databaseStatus === 'loading-cache'
          "
          class="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <div
            class="flex items-center gap-2 rounded-xl bg-base-100/85 px-4 py-3 text-sm shadow-xl backdrop-blur-md"
          >
            <span class="loading loading-sm loading-spinner" />
            {{
              t(
                databaseStatus === 'checking'
                  ? 'earthDatabaseChecking'
                  : 'earthDatabaseLoading',
              )
            }}
          </div>
        </div>

        <div
          v-else-if="databaseStatus === 'idle'"
          class="pointer-events-none absolute inset-0 flex items-center justify-center p-4"
        >
          <div
            class="pointer-events-auto max-w-md rounded-xl bg-base-100/90 p-4 text-sm shadow-xl backdrop-blur-md"
          >
            <div class="font-semibold">
              {{ t('earthDatabaseConsentTitle') }}
            </div>
            <p class="mt-1.5 leading-5 text-base-content/70">
              {{
                t('earthDatabaseConsent', {
                  download: '61.7 MB',
                  stored: '130.2 MB',
                })
              }}
            </p>
            <p v-if="recoveredCorruptCache" class="mt-1.5 text-xs text-warning">
              {{ t('earthDatabaseCacheRecovered') }}
            </p>
            <div class="mt-3 flex items-center gap-2">
              <button class="btn btn-primary btn-sm" @click="database.download">
                {{ t('earthDatabaseDownload') }}
              </button>
              <a
                class="link text-xs"
                href="https://db-ip.com/db/lite.php"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{ t('earthDatabaseLearnMore') }}
              </a>
            </div>
          </div>
        </div>

        <div
          v-else-if="databaseStatus === 'downloading'"
          class="pointer-events-none absolute inset-0 flex items-center justify-center p-4"
        >
          <div
            class="pointer-events-auto w-80 max-w-full rounded-xl bg-base-100/90 p-4 text-sm shadow-xl backdrop-blur-md"
          >
            <div class="flex items-center justify-between gap-3">
              <span class="font-semibold">{{
                t('earthDatabaseDownloading')
              }}</span>
              <span class="text-xs text-base-content/60">{{
                downloadProgressLabel
              }}</span>
            </div>
            <progress
              class="progress mt-3 w-full progress-primary"
              :value="downloadProgress"
              max="100"
            />
            <button class="btn mt-2 btn-ghost btn-sm" @click="database.cancel">
              {{ t('cancel') }}
            </button>
          </div>
        </div>

        <div
          v-else-if="databaseStatus === 'error'"
          class="pointer-events-none absolute inset-0 flex items-center justify-center p-4"
        >
          <div
            class="pointer-events-auto max-w-sm rounded-xl bg-base-100/90 p-4 text-center text-sm shadow-xl backdrop-blur-md"
          >
            <div class="text-error">{{ databaseErrorMessage }}</div>
            <button class="btn mt-3 btn-sm" @click="database.retry">
              {{ t('retry') }}
            </button>
          </div>
        </div>

        <div
          v-else-if="databaseStatus === 'ready' && originFailed"
          class="pointer-events-none absolute inset-0 flex items-center justify-center p-4"
        >
          <div
            class="rounded-xl bg-base-100/85 px-4 py-3 text-sm shadow-xl backdrop-blur-md"
          >
            {{ t('earthOriginError') }}
          </div>
        </div>

        <div
          v-else-if="showNoData"
          class="pointer-events-none absolute inset-0 flex items-center justify-center p-4"
        >
          <div
            class="rounded-xl bg-base-100/75 px-4 py-3 text-sm shadow backdrop-blur-md"
          >
            {{
              activeConnections.length
                ? t('earthNoLocatedConnections')
                : t('earthNoConnections')
            }}
          </div>
        </div>

        <div
          class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 p-4 text-center text-sm font-medium text-white transition-opacity duration-300"
          :class="zoomHintVisible ? 'opacity-100' : 'opacity-0'"
          :aria-hidden="!zoomHintVisible"
        >
          {{ t('earthWheelZoomHint', { key: zoomKey }) }}
        </div>
      </div>

      <Teleport to="body">
        <div
          v-if="hoveredEndpoint"
          class="pointer-events-none fixed z-[10000] min-w-40 rounded-lg border border-base-300 bg-base-100 p-2 text-xs shadow-xl"
          :style="tooltipStyle"
        >
          <div class="font-semibold">
            {{
              [hoveredEndpoint.city, hoveredEndpoint.country]
                .filter(Boolean)
                .join(', ') || '—'
            }}
          </div>
          <div class="mt-1 text-base-content/65">
            {{ t('earthEndpointRole') }}:
            {{ t(`earthRole_${hoveredEndpoint.role}`) }}
          </div>
          <div class="text-base-content/65">
            {{ t('connectionCount') }}: {{ hoveredEndpoint.connections }}
          </div>
          <div
            v-if="
              hoveredEndpoint.role === 'destination' &&
              hoveredEndpoint.topHosts.length
            "
            class="mt-2 border-t border-base-300 pt-1.5"
          >
            <div class="mb-1 text-base-content/55">
              {{ t('earthTopDownloadedHosts') }}
            </div>
            <div
              v-for="(item, index) in hoveredEndpoint.topHosts"
              :key="`${item.host}-${index}`"
              class="flex max-w-64 items-center justify-between gap-3 leading-5"
            >
              <span class="min-w-0 truncate font-mono">{{ item.host }}</span>
              <span class="shrink-0 text-base-content/55">{{
                formatBytes(item.downloaded)
              }}</span>
            </div>
          </div>
        </div>
      </Teleport>
    </div>
  </Teleport>
</template>
