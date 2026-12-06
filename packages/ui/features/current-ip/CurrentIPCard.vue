<script setup lang="ts">
import { IconRefresh, IconWorld } from '@tabler/icons-vue'
import CurrentIPRow from './CurrentIPRow.vue'

const { t } = useI18n()
const refreshCount = ref(0)
</script>

<template>
  <section
    aria-labelledby="current-ip-title"
    class="rounded-xl border border-base-content/10 bg-base-200 p-4"
  >
    <header class="mb-2 flex items-center justify-between gap-2">
      <OverviewCardTitle
        id="current-ip-title"
        :icon="IconWorld"
        :title="t('currentIP')"
      />
      <button
        type="button"
        class="press-tactile grid size-7 cursor-pointer place-items-center rounded-md text-base-content/60 hover:bg-base-300 hover:text-base-content"
        :aria-label="t('shortcuts.refresh')"
        :title="t('shortcuts.refresh')"
        @click="refreshCount++"
      >
        <IconRefresh :size="16" aria-hidden="true" />
      </button>
    </header>
    <div class="divide-y divide-base-content/10">
      <CurrentIPRow
        v-for="(source, index) in ['ipip.net', 'ip.sb'] as const"
        :key="source"
        :position="index + 1"
        :default-provider="source"
        :refresh-count="refreshCount"
        class="py-2 first:pt-0 last:pb-0"
      />
    </div>
  </section>
</template>
