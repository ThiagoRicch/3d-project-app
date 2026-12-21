import { formatBRL, formatDate } from '../../lib/format'

export const types = {
  column: 'Colunas', bar: 'Barras horizontais', line: 'Linhas', area: 'Área',
  stacked: 'Colunas empilhadas', pie: 'Pizza', donut: 'Rosca',
}

export interface Config {
  key: string
  title: string
  subtitle: string
  legend: string
  type: keyof typeof types
  colors: string[]
  showLegend: boolean
  showLabels: boolean
  visible: boolean
  fullWidth: boolean
  sortOrder: number
  itemLimit: number
  createdAt: string
  updatedAt: string
  updatedBy: number | null
  version: number
}

interface Sale {
  date: string
  hour: number
  online: boolean
  method: string
  count: number
  cents: number
}

interface Product {
  id: number
  sku: string
  name: string
  category: string
  priceCents: number
  units: number
  cents: number
}

export interface Analysis {
  first: string
  last: string
  sales: Sale[]
  products: Product[]
}

export interface Dataset {
  labels: string[]
  series: { name: string; values: number[] }[]
  money: boolean
  extra?: string[]
}

const number = new Intl.NumberFormat('pt-BR')
export const valueText = (v: number, money: boolean) => money ? formatBRL(v) : number.format(v)
export const ranking = (key: string) => ['best', 'least', 'earnings'].includes(key)

function dates(report: Analysis) {
  const result: string[] = []
  for (let d = Date.parse(report.first); d <= Date.parse(report.last); d += 86400000) {
    result.push(new Date(d).toISOString().slice(0, 10))
  }
  return result
}

// Dados de exemplo locais e reproduzíveis. A mesma data mantém os valores entre filtros.
export function demo(report: Analysis): Analysis {
  const sales: Sale[] = []
  const products = report.products.map(p => ({ ...p, units: 0, cents: 0 }))
  if (!products.length) return report
  for (const date of dates(report)) {
    let seed = Math.imul(Math.floor(Date.parse(date) / 86400000) + 173, 2654435761)
    function rand() {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      return (seed >>> 0) / 4294967296
    }
    const count = 24 + Math.floor(rand() * 53)
    for (let i = 0; i < count; i++) {
      const hour = 8 + Math.floor(rand() * 12)
      const online = rand() < 0.42
      const method = rand() < 0.59 ? 'PIX' : 'CARD'
      let cents = 0
      const lines = 1 + Math.floor(rand() * 3)
      for (let j = 0; j < lines; j++) {
        const p = products[Math.floor(Math.pow(rand(), 1.72) * products.length)]
        const qty = rand() < 0.23 ? 2 : 1
        p.units += qty
        p.cents += p.priceCents * qty
        cents += p.priceCents * qty
      }
      sales.push({ date, hour, online, method, cents, count: 1 })
    }
  }
  return { ...report, products, sales }
}

export function dataset(report: Analysis, config: Pick<Config, 'key' | 'itemLimit'>): Dataset {
  const { key, itemLimit } = config
  const { products, sales } = report
  const single = (name: string, labels: string[], values: number[], money = false, extra?: string[]) =>
    ({ labels, series: [{ name, values }], money, extra })

  if (ranking(key)) {
    const money = key === 'earnings'
    const field = money ? 'cents' : 'units'
    const items = products.filter(p => key === 'least' || p.units > 0)
      .sort((a, b) => (a[field] - b[field]) * (key === 'least' ? 1 : -1) || a.name.localeCompare(b.name, 'pt-BR'))
      .slice(0, itemLimit)
    return single(money ? 'Receita' : 'Unidades', items.map(p => p.name), items.map(p => p[field]), money,
      items.map(p => p.sku + ' · ' + (money ? number.format(p.units) + ' un.' : formatBRL(p.cents))))
  }
  if (key === 'categories' || key === 'category_value') {
    const money = key === 'category_value'
    const group = new Map<string, number>()
    for (const p of products) group.set(p.category, (group.get(p.category) ?? 0) + (money ? p.cents : p.units))
    const items = [...group].sort((a,b) => b[1] - a[1])
    return single(money ? 'Receita' : 'Unidades', items.map(([k]) => k), items.map(([,v]) => v), money)
  }
  if (key === 'methods') {
    const methods = ['PIX', 'CARD'].map(m => sales.filter(s => s.method === m))
    return single('Recebido', ['Pix', 'Cartão'], methods.map(group => group.reduce((n, s) => n + s.cents, 0)), true,
      methods.map(group => 'Vendas · ' + group.reduce((n,s) => n + s.count, 0)))
  }
  if (key === 'weekday') {
    const totals = Array<number>(7).fill(0)
    for (const sale of sales) totals[(new Date(sale.date).getUTCDay() + 6) % 7] += sale.count
    return single('Vendas', ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'], totals)
  }
  const hourly = key === 'hourly' || key === 'hourly_revenue'
  const volume = key === 'hourly'
  const days = dates(report)
  const labels = hourly ? Array.from({length: 24}, (_, h) => h + 'h') : days.map(formatDate)
  const byDate = new Map(days.map((d,i) => [d,i]))
  const bins = labels.map(() => ({ counter: 0, online: 0, count: 0 }))
  for (const sale of sales) {
    const bin = bins[hourly ? sale.hour : byDate.get(sale.date)!]
    bin[sale.online ? 'online' : 'counter'] += volume ? sale.count : sale.cents
    bin.count += sale.count
  }
  if (key === 'ticket') return single('Ticket médio', labels,
    bins.map(b => b.count ? Math.round((b.counter + b.online) / b.count) : 0), true)
  if (key === 'volume') return single('Vendas', labels, bins.map(b => b.count))
  return {
    labels, money: !volume,
    series: [{name: 'Balcão', values: bins.map(b => b.counter)}, {name: 'Loja virtual', values: bins.map(b => b.online)}],
  }
}
