<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{ icon: Component; title: string }>()
</script>

<template>
  <div
    class="animate-fade-slide-in flex min-w-0 flex-col overflow-hidden rounded-xl border border-base-content/10 bg-base-200 p-2 contain-size"
  >
    <OverviewCardTitle :icon="icon" :title="title" class="mx-2 mt-2 shrink-0" />
    <div class="min-h-0 flex-1" role="img" :aria-label="title">
      <slot />
    </div>
  </div>
</template>
