<script setup lang="ts">
import type { CurrentIPProvider } from './providers'
import { IconChevronDown } from '@tabler/icons-vue'
import { currentIPProviders, describeCurrentIP } from './providers'
import { useCurrentIP } from './useCurrentIP'

const props = defineProps<{
  position: number
  defaultProvider: CurrentIPProvider
  refreshCount: number
}>()
const { t } = useI18n()
const { provider, info, failed, refresh } = useCurrentIP(
  `currentIPSource${props.position}`,
  props.defaultProvider,
)
const description = computed(() =>
  info.value ? describeCurrentIP(provider.value, info.value) : '',
)
watch(() => props.refreshCount, refresh)
</script>

<template>
  <div
    class="min-w-0 max-md:grid max-md:grid-cols-[auto_minmax(0,1fr)] max-md:items-baseline max-md:gap-x-2"
  >
    <div class="relative inline-flex w-24 max-w-full items-center">
      <select
        v-model="provider"
        :aria-label="`${t('earthOriginAPI')} ${position}`"
        class="h-6 w-full cursor-pointer appearance-none rounded-md bg-transparent ps-1 pe-6 text-xs font-semibold text-base-content/70 hover:bg-base-300 hover:text-base-content"
      >
        <option
          v-for="source in currentIPProviders"
          :key="source"
          :value="source"
        >
          {{ source }}
        </option>
      </select>
      <IconChevronDown
        :size="12"
        class="pointer-events-none absolute end-1 text-base-content/55"
        aria-hidden="true"
      />
    </div>
    <div
      class="min-h-5 text-sm wrap-anywhere md:mt-1"
      aria-live="polite"
      :aria-busy="!info && !failed"
    >
      <template v-if="info">
        <span v-if="description" class="me-1 font-medium">{{
          description
        }}</span>
        <bdi
          class="inline-block max-w-full font-mono text-xs break-all text-base-content/65"
          dir="ltr"
          >{{ description ? `(${info.ip})` : info.ip }}</bdi
        >
      </template>
      <div v-else-if="failed" class="flex items-center gap-2 text-xs">
        <span class="text-error">{{ t('currentIPQueryFailed') }}</span>
        <button
          type="button"
          class="link text-primary link-hover"
          @click="refresh()"
        >
          {{ t('retry') }}
        </button>
      </div>
      <span
        v-else
        class="inline-flex items-center gap-2 text-xs text-base-content/60"
      >
        <span class="loading loading-xs loading-spinner" aria-hidden="true" />
        {{ t('currentIPQuerying') }}
      </span>
    </div>
  </div>
</template>
