<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{ icon: Component; title: string }>()
</script>

<template>
  <h3
    class="m-0 flex min-h-7 items-center gap-2 text-base font-semibold text-base-content"
  >
    <component
      :is="icon"
      class="overview-title-icon size-5 shrink-0 text-primary"
      aria-hidden="true"
    />
    {{ title }}
  </h3>
</template>
