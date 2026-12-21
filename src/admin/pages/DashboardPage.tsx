import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, ChartColumn, CreditCard, Expand, Package, RefreshCw, Settings2, ShoppingBag, Store, Wallet } from 'lucide-react'
import { api, errorMessage } from '../../api/client'
import type { Today } from '../../api/types'
import { formatBRL, formatDate } from '../../lib/format'
import { Notice, Spinner, useFetch } from '../../shared/ui'
import { ChartDialog, type OpenChart } from '../dashboard/ChartDialog'
import { dataset, demo, type Analysis, type Config } from '../dashboard/model'
import { Plot } from '../dashboard/Plot'
import '../dashboard/dashboard.css'

const url = '/api/admin/dashboard/charts'
const tabs = [['Gráficos', ChartColumn], ['Produtos', Package]] as const

function Products({ report }: { report: Analysis }) {
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState('top')
  const rows = report.products.filter(p => [p.name, p.sku, p.category].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .filter(p => order !== 'zero' || !p.units)
    .sort((a,b) => (order === 'revenue' ? b.cents - a.cents : order === 'least' ? a.units - b.units : b.units - a.units)
      || a.name.localeCompare(b.name,'pt-BR'))
  return <div className="stack">
    <div className="row">
      <input type="search" className="viz-select" aria-label="Buscar produtos" placeholder="Produto, categoria ou SKU" value={search} onChange={e => setSearch(e.target.value)}/>
      <select className="viz-select" aria-label="Ordenar produtos" value={order} onChange={e => setOrder(e.target.value)}>
        <option value="top">Mais vendidos</option><option value="least">Menos vendidos</option>
        <option value="zero">Sem vendas</option><option value="revenue">Maior receita</option>
      </select>
      <small>{rows.length} produtos</small>
    </div>
    <div className="viz-scroll">
      <table className="table"><thead><tr><th>SKU</th><th>Produto</th><th>Categoria</th><th className="num">Unidades</th><th className="num">Receita sem frete</th></tr></thead>
        <tbody>{rows.map(p => <tr key={p.id}><td>{p.sku}</td><td>{p.name}</td><td>{p.category}</td>
          <td className="num">{p.units}</td><td className="num">{formatBRL(p.cents)}</td></tr>)}</tbody></table>
      {!rows.length && <p>Nenhum produto encontrado.</p>}
    </div>
  </div>
}

const updateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit',
})

function Summary({ today }: { today: Today }) {
  return <section className="viz-summary" aria-label="Indicadores reais da loja">
    {[
      { key: 'total', label: 'Faturamento de hoje', Icon: Wallet, revenueCents: today.totalCents, count: today.totalCount },
      { key: 'counter', label: 'Balcão', Icon: Store, ...today.counter },
      { key: 'online', label: 'Loja virtual', Icon: ShoppingBag, ...today.online },
    ].map(({ key, label, Icon, revenueCents, count }) =>
      <div key={key} className={`viz-kpi viz-kpi-${key}`}>
        <h2><Icon aria-hidden="true"/>{label}</h2>
        <strong data-large={revenueCents >= 100_000_000}>{formatBRL(revenueCents)}</strong>
        <small>{count} {count === 1 ? 'venda' : 'vendas'}</small>
      </div>
    )}
    <div className="viz-kpi viz-kpi-payments">
      <h2><CreditCard aria-hidden="true"/>Pagamentos</h2>
      <dl>
        <div><dt>Pix</dt><dd>{today.payment.pixCount}</dd></div>
        <div><dt>Cartão</dt><dd>{today.payment.cardCount}</dd></div>
      </dl>
    </div>
    <Link className="viz-kpi viz-kpi-orders" to="/admin/pedidos">
      <h2><Package aria-hidden="true"/>Pedidos<ArrowUpRight aria-hidden="true"/></h2>
      <dl>
        <div><dt>A preparar</dt><dd>{today.ordersToPrepare}</dd></div>
        <div><dt>Pagamento pendente</dt><dd>{today.ordersPendingPayment}</dd></div>
      </dl>
    </Link>
  </section>
}

export function DashboardPage() {
  const [tab, setTab] = useState(0)
  const [days, setDays] = useState(14)
  const [simulated, setSimulated] = useState<boolean | null>(null)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [analysisError, setAnalysisError] = useState('')
  const [revision, setRevision] = useState(0)
  const [expanded, setExpanded] = useState<OpenChart | null>(null)
  const [saving, setSaving] = useState('')
  const [feedback, setFeedback] = useState('')
  const today = useFetch(() => api<Today>('/api/admin/stats/today'), [])
  const charts = useFetch(() => api<Config[]>(url), [])

  useEffect(() => {
    const controller = new AbortController()
    setAnalysis(null)
    setAnalysisError('')
    api<Analysis>('/api/admin/stats/analysis?days=' + days, {signal: controller.signal})
      .then(result => {
        if (controller.signal.aborted) return
        setAnalysis(result)
        setSimulated(current => current ?? !result.sales.length)
      })
      .catch(e => { if (!controller.signal.aborted) setAnalysisError(errorMessage(e)) })
    return () => controller.abort()
  }, [days,revision])
  const report = useMemo(() => analysis && simulated ? demo(analysis) : analysis, [analysis,simulated])
  const visible = charts.data?.filter(c => c.visible) ?? []
  const error = charts.error || analysisError || today.error
  useEffect(() => {
    if (!feedback) return
    const t = setTimeout(() => setFeedback(''), 3200)
    return () => clearTimeout(t)
  }, [feedback])

  async function save(c: Config) {
    setSaving(c.key)
    try {
      const { key, createdAt, updatedAt, updatedBy, ...body } = c
      const saved = await api<Config>(url + '/' + key, {method:'PUT', body})
      charts.setData(list => list?.map(row => row.key === key ? saved : row)
        .sort((a,b) => a.sortOrder - b.sortOrder || a.key.localeCompare(b.key)) ?? null)
      setFeedback('Gráfico salvo · ' + saved.title)
      return saved
    } finally {
      setSaving('')
    }
  }

  return <div className="analytics">
    <header className="viz-heading">
      <h1>Dashboard</h1>
      <div className="viz-status" role="status">
        {today.loading ? 'Atualizando indicadores…' : today.error ? 'Falha ao atualizar indicadores' : <>
          <span>Dados reais</span>
          {today.data?.generatedAt && <time dateTime={today.data.generatedAt}>
            Atualizado às {updateTime.format(new Date(today.data.generatedAt))}
          </time>}
        </>}
      </div>
      <button className="viz-refresh" aria-label="Atualizar painel" aria-busy={today.loading || charts.loading}
        disabled={!!saving || charts.loading || today.loading}
        onClick={() => {today.reload();charts.reload();setRevision(v => v+1)}}>
        <RefreshCw size={16} aria-hidden="true"/>Atualizar
      </button>
    </header>
    {today.data && <Summary today={today.data}/>}
    {error && <Notice kind="error">{error}</Notice>}
    <div className="viz-controls">
      <nav aria-label="Análises do painel">
        {tabs.map(([name,Icon],i) => <button key={name} aria-pressed={tab === i} onClick={() => setTab(i)}><Icon size={17}/>{name}</button>)}
      </nav>
      <div className="viz-tools">
        <select className="viz-select" aria-label="Origem dos dados" value={simulated ? 'demo' : 'live'} onChange={e => setSimulated(e.target.value === 'demo')}>
          <option value="live">Vendas reais</option><option value="demo">Demonstração</option>
        </select>
        <select className="viz-select" aria-label="Período" value={days} onChange={e => setDays(+e.target.value)}>
          {[1,7,14,30,60,90].map(n => <option key={n} value={n}>{n === 1 ? 'Hoje' : 'Últimos ' + n + ' dias'}</option>)}
        </select>
      </div>
    </div>
    {feedback && <div role="status" className="viz-toast">{feedback}</div>}
    {analysis && <div className="viz-period">
      {simulated ? <><b>Demonstração</b><span>Exemplos fictícios. O faturamento real permanece intacto.</span>
        <button className="link-btn" onClick={() => setSimulated(false)}>Ver vendas reais</button></> :
        <span>Vendas confirmadas · sem simulações ou pagamentos de teste</span>}
      <time>{formatDate(analysis.first)} – {formatDate(analysis.last)}</time>
    </div>}
    {(!charts.data || !report) && !error && <Spinner/>}
    {charts.data && report && <>
      {tab === 0 && <div className="viz-grid">
        {!visible.length && <p>Nenhum gráfico disponível para exibição.</p>}
        {visible.map(c => <section className="viz-section" data-wide={c.fullWidth} key={c.key} data-chart={c.key}>
          <header className="viz-head">
            <div><h2>{c.title}{simulated && <span className="viz-demo">Exemplo</span>}</h2><p>{c.subtitle}</p></div>
            <div className="viz-tools">
              <button aria-label={'Expandir ' + c.title} title="Expandir" disabled={!!saving}
                onClick={e => setExpanded({config:c,origin:e.currentTarget.closest('section')!,settings:false})}><Expand/></button>
              <button aria-label={'Personalizar ' + c.title} title="Personalizar" disabled={!!saving}
                onClick={e => setExpanded({config:c,origin:e.currentTarget.closest('section')!,settings:true})}><Settings2/></button>
            </div>
          </header>
          <Plot config={c} data={dataset(report,c)}/>
        </section>)}
      </div>}
      {tab === 1 && <Products report={report}/>}
      {expanded && <ChartDialog entry={expanded} report={report} simulated={!!simulated} save={save} close={() => setExpanded(null)}/>}
    </>}
  </div>
}
