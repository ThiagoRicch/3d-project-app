import { useEffect, useRef, useState } from 'react'
import { init, use, type EChartsType, type EChartsCoreOption } from 'echarts/core'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { dataTip, type TipLine } from '../dataTip'
import { ranking, valueText, type Config, type Dataset } from './model'

use([BarChart, LineChart, PieChart, GridComponent, TooltipComponent, CanvasRenderer])

const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })
const sum = (values: number[]) => values.reduce((a,b) => a + b, 0)

function circular(data: Dataset): Dataset {
  if (data.series.length === 1) return data
  return {
    labels: data.series.map(s => s.name), money: data.money,
    series: [{ name: data.money ? 'Receita' : 'Vendas', values: data.series.map(s => sum(s.values)) }],
  }
}

function chartOptions(config: Config, data: Dataset, width: number, dark: boolean, motion: boolean) {
  const { type, colors, showLabels } = config
  const pie = type === 'pie' || type === 'donut'
  const horizontal = type === 'bar'
  const line = type === 'line' || type === 'area'
  const multi = data.series.length > 1
  const byLabel = pie || config.key === 'weekday'
  const color = (i: number) => colors[i % colors.length]
  const ink = dark ? '#e0e5f4' : '#3b3750'
  const muted = dark ? '#acb7cf' : '#615e77'
  const gridColor = dark ? '#ffffff23' : '#5a48812b'
  const small = width < 460
  const { labels, series, money } = data
  const total = sum(series[0].values)
  const format = (n: number) => valueText(n, money)
  const short = (n: number) => (money ? 'R$ ' : '') + compact.format(money ? n / 100 : n)
  const labelEvery = Math.max(1, Math.ceil(labels.length * (money ? 78 : 38) * series.length / width))
  function tooltip(params: { dataIndex: number } | { dataIndex: number }[]) {
    const index = (Array.isArray(params) ? params[0] : params)?.dataIndex
    if (index == null) return ''
    const point = sum(series.map(s => s.values[index]))
    const lines: TipLine[] = multi
      ? series.map((s, i) => ({ label: s.name, value: format(s.values[index]), color: color(i) }))
      : []
    if (!multi && total && config.key !== 'ticket' && !ranking(config.key)) {
      lines.push({ label: percent.format(point / total) + ' do total' })
    }
    const extra = data.extra?.[index]
    if (extra) lines.push({ label: extra })
    const unit = ranking(config.key) || config.key === 'categories' ? 'unidade' : 'venda'
    return dataTip({
      kind: 'viz',
      heading: labels[index],
      color: multi ? undefined : color(byLabel ? index : 0),
      value: format(point),
      unit: money ? undefined : unit + (point === 1 ? '' : 's'),
      lines,
    })
  }
  const base = {
    color: colors, animation: motion, animationDuration: 480, animationDurationUpdate: 340,
    animationEasing: 'cubicOut', textStyle: { fontFamily: '"DM Sans Variable", sans-serif', color: ink },
    tooltip: {
      trigger: pie ? 'item' : 'axis', confine: true, triggerOn: 'mousemove|click',
      transitionDuration: motion ? 0.15 : 0, hideDelay: 75,
      padding: 0, borderWidth: 0, backgroundColor: 'transparent', formatter: tooltip,
      extraCssText: 'box-shadow:none;white-space:normal;pointer-events:none;',
      axisPointer: {
        type: line ? 'line' : 'shadow', lineStyle: { color: '#a38cf9', type: 'dashed' },
        shadowStyle: { color: '#8f88f61b' },
      },
    },
  }
  if (pie) {
    const donut = type === 'donut'
    const inside = donut || small
    return {
      ...base, series: [{
        type: 'pie', radius: [donut ? '45%' : 0, inside ? '86%' : '75%'], center: ['50%', '50%'],
        minShowLabelAngle: inside ? 23 : 4, avoidLabelOverlap: true,
        itemStyle: { borderColor: dark ? '#151521' : '#fff', borderWidth: 2, borderRadius: 3 },
        emphasis: { scaleSize: 6, itemStyle: { shadowBlur: 16, shadowColor: '#6d67fd55' } },
        label: {
          show: showLabels, position: inside ? 'inside' : 'outside', fontSize: 11, fontWeight: 700,
          color: inside ? '#fff' : ink, textBorderWidth: inside ? 2 : 0, textBorderColor: '#1b184550',
          formatter: ({value}: {value: number}) => inside ? percent.format(value / total) : short(value) + '\n' + percent.format(value / total),
        },
        labelLine: { length: 12, length2: 12 }, labelLayout: { hideOverlap: true },
        data: labels.map((name,i) => ({ name, value: series[0].values[i], itemStyle: { color: color(i) } })),
      }],
    }
  }
  const category = {
    type: 'category', data: labels, inverse: horizontal, axisTick: { show: false }, axisLine: { show: false },
    axisLabel: {
      color: muted, fontSize: 11, hideOverlap: true, margin: 10, overflow: 'truncate',
      width: horizontal ? Math.min(260, width * .36) : 95,
      interval: horizontal ? 0 : 'auto', rotate: !horizontal && labels.some(l => l.length > 12) ? 28 : 0,
    },
  }
  const value = {
    type: 'value', minInterval: 1, splitNumber: small ? 3 : 5,
    axisLabel: { color: muted, fontSize: 11, formatter: short, hideOverlap: true },
    splitLine: { lineStyle: { color: gridColor, type: 'dashed' } },
  }
  return {
    ...base,
    grid: { top: 30, bottom: 8, left: 5, right: horizontal && showLabels ? (money ? 86 : 42) : 16, containLabel: true },
    xAxis: horizontal ? value : category, yAxis: horizontal ? category : value,
    series: series.map((s, i) => ({
      name: s.name, type: line ? 'line' : 'bar', stack: type === 'stacked' ? 'total' : undefined,
      smooth: type === 'area' ? .28 : false, barMaxWidth: horizontal ? 26 : 58, barCategoryGap: '22%',
      showSymbol: labels.length < 40, symbol: 'circle', symbolSize: 6,
      lineStyle: { width: 2.5 }, areaStyle: type === 'area' ? { opacity: .16 } : undefined,
      emphasis: { focus: 'series', itemStyle: { shadowBlur: 12, shadowColor: color(i) + '55' } },
      itemStyle: { color: color(i), borderRadius: horizontal ? [0,4,4,0] : [4,4,0,0] },
      label: {
        show: showLabels, color: ink, fontSize: 11, fontWeight: 700,
        position: horizontal ? 'right' : type === 'stacked' && multi ? 'inside' : 'top',
        formatter: ({value, dataIndex}: {value: number; dataIndex: number}) =>
          ((!horizontal && dataIndex % labelEvery) || (!value && !horizontal)) ? '' : short(value),
      },
      labelLayout: { hideOverlap: true },
      data: byLabel ? s.values.map((v,j) => ({value: v, itemStyle:{color: color(j)}})) : s.values,
    })),
  }
}

export function Plot({ config, data }: { config: Config; data: Dataset }) {
  const root = useRef<HTMLDivElement>(null)
  const chart = useRef<EChartsType | null>(null)
  const index = useRef(-1)
  const [active, setActive] = useState('')
  const pie = ['pie','donut'].includes(config.type)
  const shown = pie ? circular(data) : data
  const count = shown.labels.length
  const noData = !count || (!shown.series.some(s => s.values.some(Boolean)) && (pie || config.key !== 'least'))
  const custom = config.legend?.trim()
  const legend = pie && count <= 12 ? shown.labels : shown.series.map(s => s.name)
  const replaceLegend = custom && legend.length === 1 && !pie
  const key = JSON.stringify([config.type, config.colors, config.showLabels, config.key, shown])

  useEffect(() => {
    if (!root.current || noData) return
    const el = root.current
    const instance = init(el, undefined, { renderer: 'canvas' })
    chart.current = instance
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let width = 0
    function draw() {
      if (!el.clientWidth || !el.clientHeight) return
      width = el.clientWidth
      instance.resize({ silent: true })
      const dark = document.documentElement.dataset.theme === 'dark'
      instance.setOption(chartOptions(config, shown, width, dark, !motion.matches && !el.closest('dialog')) as EChartsCoreOption, true)
    }
    draw()
    const observer = new ResizeObserver(() => {
      if (width !== el.clientWidth) draw()
      else if (el.clientHeight !== instance.getHeight()) instance.resize()
    })
    observer.observe(el)
    const theme = new MutationObserver(draw)
    theme.observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']})
    motion.addEventListener('change', draw)
    return () => {
      observer.disconnect()
      theme.disconnect()
      motion.removeEventListener('change', draw)
      instance.dispose()
      chart.current = null
      index.current = -1
    }
  }, [key, noData])

  function highlight(i: number) {
    index.current = (i + count) % count
    if (config.type === 'bar' && root.current?.parentElement) {
      const view = root.current.parentElement
      const center = (index.current + .5) * root.current.clientHeight / count
      if (center < view.scrollTop + 30 || center > view.scrollTop + view.clientHeight - 30) {
        view.scrollTop = center - view.clientHeight / 2
      }
    }
    chart.current?.dispatchAction({type: 'showTip', seriesIndex: 0, dataIndex: index.current})
    setActive(shown.labels[index.current] + ' · ' + shown.series.map(s =>
      s.name + ' ' + valueText(s.values[index.current], shown.money)).join(', '))
  }

  if (noData) return <div className="viz-empty">Sem vendas para este gráfico no período.</div>
  return (
    <div className="viz-body">
      {config.showLegend && <div className="viz-legend">
        {custom && !replaceLegend && <b>{custom}</b>}
        {legend.map((name,i) =>
        <span key={i}><i style={{background: config.colors[i % config.colors.length]}} />{replaceLegend ? custom : name}</span>)}</div>}
      <div className="viz-viewport">
        <div ref={root} className="viz-canvas" style={{ minHeight: config.type === 'bar' ? 45 + count * 33 : undefined }}
          tabIndex={0} role="group" aria-label={config.title + '. Use as setas para consultar os valores.'}
          onFocus={e => { if (e.currentTarget.matches(':focus-visible')) highlight(0) }}
          onBlur={() => chart.current?.dispatchAction({type: 'hideTip'})}
          onKeyDown={e => {
            if (e.key === 'Escape') chart.current?.dispatchAction({type: 'hideTip'})
            if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) {
              e.preventDefault()
              highlight(index.current + (['ArrowLeft','ArrowUp'].includes(e.key) ? -1 : 1))
            }
          }} />
        <span className="viz-sr" aria-live="polite">{active}</span>
      </div>
    </div>
  )
}
