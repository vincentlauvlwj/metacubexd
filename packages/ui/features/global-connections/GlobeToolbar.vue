<script setup lang="ts">
import type { EarthProjection } from './earth/projection'
import type { EarthVisualMode } from './earth/renderer-types'
import {
  IconMapPin,
  IconMapPinOff,
  IconMaximize,
  IconMinimize,
  IconPlayerPause,
  IconPlayerPlay,
} from '@tabler/icons-vue'

const projection = defineModel<EarthProjection>('projection', {
  required: true,
})
const visualMode = defineModel<EarthVisualMode>('visualMode', {
  required: true,
})
const cityLabels = defineModel<boolean>('cityLabels', { required: true })
const rotationPaused = defineModel<boolean>('rotationPaused', {
  required: true,
})
const expanded = defineModel<boolean>('expanded', { required: true })
const { t } = useI18n()

const labelsAction = computed(() =>
  t(cityLabels.value ? 'earthHideCityLabels' : 'earthShowCityLabels'),
)
const rotationAction = computed(() =>
  t(rotationPaused.value ? 'earthResumeRotation' : 'earthPauseRotation'),
)
const expandAction = computed(() =>
  t(expanded.value ? 'earthCollapse' : 'earthExpand'),
)

const segmentGroupClass =
  'flex h-8 shrink-0 items-stretch gap-0.5 rounded-lg border border-base-content/10 bg-base-100 p-0.5'
const segmentButtonClass =
  'press-tactile cursor-pointer rounded-md px-1.5 text-xs font-medium text-base-content/65 hover:bg-base-300 hover:text-base-content aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-primary-content sm:px-2'
const iconButtonClass =
  'press-tactile grid size-8 cursor-pointer place-items-center rounded-md text-base-content/65 hover:bg-base-300 hover:text-base-content aria-pressed:bg-primary/12 aria-pressed:text-primary'
</script>

<template>
  <div
    class="flex min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1.5"
  >
    <div class="flex max-w-full flex-wrap items-center justify-end gap-1.5">
      <div
        role="group"
        :aria-label="t('earthProjection')"
        :class="segmentGroupClass"
      >
        <button
          v-for="value in ['3d', '2d'] as const"
          :key="value"
          type="button"
          :class="segmentButtonClass"
          :aria-pressed="projection === value"
          @click="projection = value"
        >
          {{ value.toUpperCase() }}
        </button>
      </div>
      <div
        v-if="projection === '3d'"
        role="group"
        :aria-label="t('earthVisualStyle')"
        :class="segmentGroupClass"
      >
        <button
          v-for="value in ['flat', 'space'] as const"
          :key="value"
          type="button"
          :class="segmentButtonClass"
          :aria-pressed="visualMode === value"
          @click="visualMode = value"
        >
          {{ t(`earthVisualStyle_${value}`) }}
        </button>
      </div>
    </div>

    <div class="flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        :class="iconButtonClass"
        :aria-label="labelsAction"
        :title="labelsAction"
        :aria-pressed="cityLabels"
        @click="cityLabels = !cityLabels"
      >
        <IconMapPin v-if="cityLabels" :size="16" aria-hidden="true" />
        <IconMapPinOff v-else :size="16" aria-hidden="true" />
      </button>
      <button
        v-if="projection === '3d'"
        type="button"
        :class="iconButtonClass"
        :aria-label="rotationAction"
        :title="rotationAction"
        :aria-pressed="rotationPaused"
        @click="rotationPaused = !rotationPaused"
      >
        <IconPlayerPlay v-if="rotationPaused" :size="16" aria-hidden="true" />
        <IconPlayerPause v-else :size="16" aria-hidden="true" />
      </button>
      <span
        class="mx-1 h-4 border-s border-base-content/15"
        aria-hidden="true"
      />
      <button
        type="button"
        :class="iconButtonClass"
        :aria-label="expandAction"
        :title="expandAction"
        :aria-pressed="expanded"
        @click="expanded = !expanded"
      >
        <IconMinimize v-if="expanded" :size="16" aria-hidden="true" />
        <IconMaximize v-else :size="16" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
