import { useLayoutEffect, useRef, useState } from 'react'
import {
  ChartArea, ChartBar, ChartColumn, ChartColumnStacked, ChartLine, ChartNoAxesCombined, ChartPie,
  Donut, Save, Settings2, Table2, X, type LucideIcon,
} from 'lucide-react'
import { dataset, ranking, types, valueText, type Config, type Analysis } from './model'
import { Plot } from './Plot'
import { Notice } from '../../shared/ui'
import { errorMessage } from '../../api/client'

const chartIcons = {
  column: ChartColumn, bar: ChartBar, line: ChartLine, area: ChartArea,
  pie: ChartPie, donut: Donut, stacked: ChartColumnStacked,
} satisfies Record<Config['type'], LucideIcon>
const chartTypes = Object.keys(chartIcons) as Config['type'][]

export interface OpenChart {
  config: Config
  origin: HTMLElement
  settings: boolean
}

interface Props {
  entry: OpenChart
  report: Analysis
  simulated: boolean
  save: (config: Config) => Promise<Config>
  close: () => void
}

export function ChartDialog({entry, report, simulated, save, close}: Props) {
  const modal = useRef<HTMLDialogElement>(null)
  const pending = useRef(false)
  const [original, setOriginal] = useState(entry.config)
  const [draft, setDraft] = useState(original)
  const [settings, setSettings] = useState(entry.settings)
  const [table, setTable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = JSON.stringify(original) !== JSON.stringify(draft)
  const data = dataset(report, draft)

  function transform() {
    const start = entry.origin.isConnected ? entry.origin.getBoundingClientRect() : new DOMRect(innerWidth / 2,innerHeight / 2,1,1)
    const end = modal.current!.getBoundingClientRect()
    const x = start.x + start.width / 2 - end.x - end.width / 2
    const y = start.y + start.height / 2 - end.y - end.height / 2
    return 'translate(' + x + 'px,' + y + 'px) scale(' + Math.min(1,start.width/end.width) + ',' + Math.max(.15,Math.min(1,start.height/end.height)) + ')'
  }
  useLayoutEffect(() => {
    const el = modal.current!
    el.showModal()
    const animation = !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? el.animate([{ transform: transform(), opacity:.35 }, { transform:'none', opacity:1 }],
        {duration: 460, easing:'cubic-bezier(.18,.82,.2,1)'}) : null
    return () => {
      animation?.cancel()
      el.close()
    }
  }, [entry])

  function dismiss() {
    if (pending.current || busy) return
    pending.current = true
    const el = modal.current!
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return close()
    el.dataset.closing = 'true'
    el.animate([{transform:getComputedStyle(el).transform, opacity:1}, {transform:transform(), opacity:0}],
      {duration:300, easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'}).onfinish = close
  }

  async function submit() {
    if (!dirty || busy || pending.current) return
    setBusy(true)
    setError('')
    try {
      const updated = await save(draft)
      setOriginal(updated)
      setDraft(updated)
      setSettings(false)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function change(changes: Partial<Config>) {
    setDraft(prev => ({...prev, ...changes}))
    setError('')
  }

  const controls = [
    ['showLegend','Exibir legenda'], ['showLabels','Exibir valores'],
    ['fullWidth','Largura completa'],
  ] as const
  const valid = draft.title.trim() && draft.itemLimit >= 3 && draft.itemLimit <= 20 &&
    Number.isInteger(draft.itemLimit) && draft.sortOrder >= 1 && draft.sortOrder <= 999 && Number.isInteger(draft.sortOrder)

  return <dialog className="viz-modal" ref={modal} aria-labelledby="viz-expanded-title"
    onCancel={e => {e.preventDefault(); dismiss()}}
    onClick={e => {if (e.target === modal.current) dismiss()}}>
    <div className="viz-frame">
      <header className="viz-head">
        <div>
          <span className="viz-source">{simulated ? 'Demonstração' : 'Vendas reais'} · {draft.key}</span>
          <h2 id="viz-expanded-title">{draft.title || 'Sem título'}</h2>
          <p>{draft.subtitle}</p>
        </div>
        <div className="viz-tools">
          <button aria-pressed={table} title="Ver tabela de dados" aria-label="Ver tabela de dados" onClick={() => setTable(!table)}>
            {table ? <ChartNoAxesCombined/> : <Table2/>}
          </button>
          <button title="Personalizar" aria-label="Personalizar" aria-pressed={settings} onClick={() => setSettings(!settings)}><Settings2/></button>
          <button title="Fechar" aria-label="Fechar gráfico" onClick={dismiss}><X/></button>
        </div>
      </header>
      <div className="viz-focus" data-settings={settings}>
        {table ? <div className="viz-scroll">
          <table className="table"><thead><tr><th>Referência</th>{data.series.map(s => <th key={s.name}>{s.name}</th>)}
            {data.extra && <th>Detalhe</th>}</tr></thead>
            <tbody>{data.labels.map((label, i) => <tr key={i}><td>{label}</td>
              {data.series.map(s => <td key={s.name}>{valueText(s.values[i],data.money)}</td>)}
              {data.extra && <td>{data.extra[i]}</td>}</tr>)}</tbody>
          </table>
        </div> : <Plot config={draft} data={data}/>}
        {settings && <fieldset className="viz-editor" disabled={busy}>
          <div role="group" aria-labelledby="viz-type-label">
            <strong id="viz-type-label">Tipo de gráfico</strong>
            <div className="viz-types">
              {chartTypes.map(type => {
                const Icon = chartIcons[type]
                return <button key={type} type="button" data-type={type} aria-pressed={draft.type === type}
                  aria-label={types[type]} title={types[type]} onClick={() => { change({type}); setTable(false) }}>
                  <Icon size={19} aria-hidden="true" />
                  {type === 'bar' ? 'Barras' : types[type]}
                </button>
              })}
            </div>
          </div>
          <label className="field">Título<input required maxLength={90} value={draft.title} onChange={e => change({title:e.target.value})}/></label>
          <label className="field">Subtítulo<textarea maxLength={160} rows={2} value={draft.subtitle} onChange={e => change({subtitle:e.target.value})}/></label>
          <label className="field">Texto da legenda<input maxLength={64} placeholder="Automático" value={draft.legend ?? ''} onChange={e => change({legend:e.target.value})}/></label>
          <div>
            <strong>Paleta de cores</strong>
            <div className="viz-palette">{draft.colors.map((color, i) =>
              <input key={i} aria-label={'Cor ' + (i + 1)} title={color} type="color" value={color}
                onChange={e => change({colors:draft.colors.map((c,j) => j === i ? e.target.value : c)})} />)}</div>
            <small>As cores seguem a ordem das séries ou das fatias.</small>
          </div>
          <div className="viz-number">
            <label className="field">Ordem<input type="number" required min={1} max={999} value={draft.sortOrder || ''}
              onChange={e => change({sortOrder:Number(e.target.value)})}/></label>
            {ranking(draft.key) && <label className="field">Produtos<input type="number" min={3} max={20} required value={draft.itemLimit || ''}
              onChange={e => change({itemLimit:Number(e.target.value)})}/><small>De 3 a 20</small></label>}
          </div>
          {controls.map(([key,label]) => <label key={key} className="check">
            <input type="checkbox" checked={draft[key]} onChange={e => change({[key]:e.target.checked})}/>{label}
          </label>)}
        </fieldset>}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <footer>
        <span>{dirty ? 'Alterações não salvas' : 'Versão ' + original.version + ' · ' + new Date(original.updatedAt).toLocaleString('pt-BR')}</span>
        {dirty && <button className="btn btn-small" disabled={busy} onClick={() => {setDraft(original);setError('')}}>Desfazer</button>}
        <button className="btn btn-primary btn-small" disabled={!dirty || busy || !valid} onClick={submit}><Save size={16}/>{busy ? 'Salvando…' : 'Salvar'}</button>
      </footer>
    </div>
  </dialog>
}
