<script setup lang="ts">
import type { SankeySeriesOption } from 'echarts/charts'
import type { TooltipComponentOption } from 'echarts/components'
import type { ComposeOption, EChartsType } from 'echarts/core'
import type { Topology, TopologyLink, TopologyNode } from './topology'
import { SankeyChart } from 'echarts/charts'
import { TooltipComponent } from 'echarts/components'
import { init, use } from 'echarts/core'
import { LabelLayout } from 'echarts/features'
import { SVGRenderer } from 'echarts/renderers'

const props = defineProps<{ topology: Topology; expanded: boolean }>()
const emit = defineEmits<{ inspect: [boolean] }>()
use([SankeyChart, TooltipComponent, LabelLayout, SVGRenderer])
const { t, locale } = useI18n()
const config = useConfigStore()
const el = useTemplateRef('el')
const { width, height } = useElementSize(el)
const reducedMotion = usePreferredReducedMotion()
const colors = ['#6a6fc5', '#a8d4a0', '#fddb8a', '#f2a0a0']
const layers = [
  'sourceIP',
  'ruleMatch',
  'proxyChainEntry',
  'proxyChainExit',
] as const
let chart: EChartsType | undefined

function render() {
  if (!el.value || !width.value || !height.value) return
  if (!chart) {
    chart = init(el.value, undefined, { renderer: 'svg' })
    chart.on('mouseover', () => emit('inspect', true))
    chart.on('mouseout', () => emit('inspect', false))
  }
  if (width.value !== chart.getWidth() || height.value !== chart.getHeight())
    chart.resize()
  const nodes = props.topology.nodes
  const names = new Map(nodes.map((node) => [node.id, node.name]))
  const layerSizes = [0, 0, 0, 0]
  for (const node of nodes) layerSizes[node.depth]!++
  const fontSize = width.value < 640 ? 10 : 12
  const labelWidth = Math.min(
    props.expanded ? 300 : 200,
    Math.max(35, width.value / 4 - 16),
  )
  const style = getComputedStyle(el.value)
  const options: ComposeOption<SankeySeriesOption | TooltipComponentOption> = {
    textStyle: { color: style.color, fontFamily: style.fontFamily },
    animation: reducedMotion.value !== 'reduce',
    tooltip: {
      trigger: 'item',
      confine: true,
      backgroundColor: style.backgroundColor,
      borderColor: style.borderTopColor,
      textStyle: { color: style.color },
      formatter(params) {
        const item = Array.isArray(params) ? params[0]! : params
        const detail = document.createElement('div')
        detail.style.whiteSpace = 'pre-line'
        detail.style.overflowWrap = 'anywhere'
        if (item.dataType === 'edge') {
          const link = item.data as TopologyLink
          detail.textContent = `${names.get(link.source)} → ${names.get(link.target)}\n${t('connectionCount')}: ${link.count}`
        } else {
          const node = item.data as TopologyNode
          detail.textContent = `${node.name}\n${t('nodeType')}: ${t(layers[node.depth]!)}`
        }
        return detail
      },
    },
    series: [
      {
        type: 'sankey',
        data: nodes,
        links: props.topology.links,
        left: 10,
        right: 10,
        top: 12,
        bottom: 12,
        nodeWidth: 15,
        nodeGap: Math.min(
          4,
          (height.value - 24) / (2 * Math.max(...layerSizes, 1)),
        ),
        nodeAlign: 'left',
        emphasis: { focus: 'trajectory' },
        itemStyle: { borderWidth: 0 },
        lineStyle: { color: 'gradient', curveness: 0.5 },
        levels: colors.map((color, depth) => ({
          depth,
          itemStyle: { color },
          label: { position: depth === 3 ? 'left' : 'right' },
        })),
        label: {
          color: style.color,
          fontSize,
          formatter: ({ name }) => name,
          width: labelWidth,
          overflow: 'truncate',
        },
        labelLayout: { hideOverlap: true },
      },
    ],
  }
  chart.setOption(options)
}
function endInspection() {
  chart?.dispatchAction({ type: 'hideTip' })
  emit('inspect', false)
}
watch(
  [
    () => props.topology,
    () => props.expanded,
    width,
    height,
    () => config.curTheme,
    () => config.enableTwemoji,
    () => config.fontFamily,
    locale,
    reducedMotion,
  ],
  render,
  { flush: 'post', immediate: true },
)
onBeforeUnmount(() => {
  chart?.dispose()
})
</script>

<template>
  <div
    ref="el"
    role="img"
    :aria-label="t('connectionTopology')"
    class="border-base-content/15 bg-base-200 text-base-content"
    @pointerleave="endInspection"
    @touchend="endInspection"
    @touchcancel="endInspection"
  />
</template>
