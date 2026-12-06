import type { CurrentIPProvider } from './providers'
import { useQuery } from '@tanstack/vue-query'
import { useLocalStorage } from '@vueuse/core'
import { currentIPProviders, fetchCurrentIP } from './providers'

export function useCurrentIP(
  storageKey: string,
  defaultProvider: CurrentIPProvider,
) {
  const saved = useLocalStorage<CurrentIPProvider>(storageKey, defaultProvider)
  const provider = computed({
    get: () =>
      currentIPProviders.includes(saved.value) ? saved.value : defaultProvider,
    set: (value: CurrentIPProvider) => {
      saved.value = value
    },
  })
  const query = useQuery({
    queryKey: computed(() => ['public-ip', provider.value] as const),
    queryFn: ({ queryKey: [, source], signal }) =>
      fetchCurrentIP(source, signal),
    enabled: import.meta.client,
  })
  return {
    provider,
    info: computed(() => (query.isError.value ? undefined : query.data.value)),
    failed: query.isError,
    // Rows showing the same service can refresh together.
    refresh: () => query.refetch({ cancelRefetch: false }),
  }
}
