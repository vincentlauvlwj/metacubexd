import type { ConnectionRawMessage } from '~/types'
import { connectionMatchesGlobalFilter } from './globalFilter'
import { chainMatchesQuickFilter, parseQuickFilterTerms } from './quickFilter'

// The table and overview share the session's search and source selection.
export function useConnectionFilters() {
  const config = useConfigStore()
  const { t } = useI18n()
  const globalFilter = useState('connections-search', () => '')
  const sourceIPFilter = useState('connections-source-filter', () => '')
  const enableQuickFilter = useLocalStorage('enableQuickFilter', false)
  const quickTerms = computed(() =>
    enableQuickFilter.value
      ? parseQuickFilterTerms(config.quickFilterText)
      : [],
  )
  const tags = computed(
    () =>
      new Map(
        config.clientSourceIPTags.map((tag) => [tag.sourceIP, tag.tagName]),
      ),
  )
  function sourceLabel(ip: string) {
    const source = ip || t('inner')
    return tags.value.get(source) || source
  }
  function filterConnections<T extends ConnectionRawMessage>(
    connections: T[],
  ): T[] {
    const search = globalFilter.value
    const source = sourceIPFilter.value
    const terms = quickTerms.value
    if (!terms.length && !search && !source) return connections
    return connections.filter(
      (conn) =>
        (!source || sourceLabel(conn.metadata.sourceIP) === source) &&
        (!terms.length || !chainMatchesQuickFilter(conn.chains, terms)) &&
        (!search || connectionMatchesGlobalFilter(conn, search)),
    )
  }
  return {
    globalFilter,
    sourceIPFilter,
    enableQuickFilter,
    sourceLabel,
    filterConnections,
  }
}
