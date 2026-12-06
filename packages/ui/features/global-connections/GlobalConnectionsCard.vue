<script setup lang="ts">
const GlobeView = defineAsyncComponent(() => import('./GlobeView.vue'))
const endpoint = useEndpointStore()
const generation = ref(0)

// Scope DNS results, in-flight lookups and byte counters to one backend.
watch(
  [
    () => endpoint.selectedEndpoint,
    () => endpoint.currentEndpoint?.url,
    () => endpoint.currentEndpoint?.secret,
  ],
  () => {
    generation.value++
  },
  { flush: 'sync' },
)
</script>

<template>
  <section class="rounded-xl border border-base-content/10 bg-base-200 p-4">
    <GlobeView :key="generation" />
  </section>
</template>
