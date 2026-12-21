import { Box, Pencil, Save, Store, Truck, Warehouse } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../../api/client'
import type { Settings, ShippingRegion } from '../../api/types'
import { formatBRL } from '../../lib/format'
import { Modal, Notice, Spinner, useFetch } from '../../shared/ui'
import { refreshStoreInfo } from '../../shared/useStoreInfo'

export function SettingsPage() {
  const settings = useFetch(() => api<Settings>('/api/admin/settings'), [])
  const regions = useFetch(() => api<ShippingRegion[]>('/api/admin/shipping-regions'), [])
  const [editing, setEditing] = useState<ShippingRegion | 'new' | null>(null)

  return (
    <div className="preferences">
      <h1>Configurações da loja</h1>
      {settings.error && <Notice kind="error">{settings.error}</Notice>}
      {settings.loading && !settings.data && <Spinner />}
      {settings.data && (
        <StoreForm
          initial={settings.data}
          onSaved={(saved) => {
            settings.setData(saved)
            void refreshStoreInfo() // nome e horário mudam na hora no menu, na aba, na loja virtual e na maquete
          }}
        />
      )}

      <section className="pref-row">
        <header>
          <h2><Truck /> Frete por região</h2>
          <p>A primeira região que atender ao CEP ou à UF define o frete.</p>
          <button className="btn btn-small" onClick={() => setEditing('new')}>+ Nova região</button>
        </header>
        <div className="region-table">
          {regions.loading && !regions.data && <Spinner />}
          {regions.error && <Notice kind="error">{regions.error}</Notice>}
          {regions.data && (
            <table className="table">
              <thead>
                <tr>
                  <th>Ordem</th>
                  <th>Região</th>
                  <th>Critério</th>
                  <th className="num">Valor</th>
                  <th>Ativa</th>
                  <th aria-label="Editar" />
                </tr>
              </thead>
              <tbody>
                {regions.data.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => setEditing(r)}>
                    <td>{r.sortOrder}</td>
                    <td>{r.name}</td>
                    <td className="muted small">{r.cepFrom ? `CEP ${r.cepFrom}–${r.cepTo}` : r.states}</td>
                    <td className="num">{formatBRL(r.priceCents)}</td>
                    <td>{r.active ? 'Sim' : 'Não'}</td>
                    <td><button className="icon-btn" aria-label={`Editar ${r.name}`} onClick={(e) => {
                      e.stopPropagation()
                      setEditing(r)
                    }}><Pencil size={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {editing && (
        <RegionModal
          region={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            regions.reload()
          }}
        />
      )}
    </div>
  )
}

function fields(settings: Settings) {
  return {
    storeName: settings.storeName,
    openHour: String(settings.openHour),
    closeHour: String(settings.closeHour),
    free: (settings.freeShippingThresholdCents / 100).toFixed(2).replace('.', ','),
    speed: String(settings.simulatorSpeed),
    lowStock: String(settings.lowStockThreshold ?? 5),
    notice: settings.preparationNotice ?? '',
  }
}

function StoreForm({ initial, onSaved }: { initial: Settings; onSaved: (saved: Settings) => void }) {
  const [f, setF] = useState(() => fields(initial))
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const original = fields(initial)
  const dirty = (Object.keys(f) as (keyof typeof f)[]).some((k) => f[k] !== original[k])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!dirty || busy) return
    if (!f.storeName.trim()) return setError('Informe o nome da papelaria.')
    if (+f.openHour >= +f.closeHour) return setError('A abertura deve ser anterior ao fechamento.')
    setBusy(true)
    setError(null)
    try {
      const updated = await api<Settings>('/api/admin/settings', {
        method: 'PUT',
        body: {
          storeName: f.storeName.trim(),
          openHour: Number(f.openHour),
          closeHour: Number(f.closeHour),
          freeShippingThresholdCents: Math.round(Number(f.free.replace(',', '.')) * 100),
          simulatorSpeed: Number(f.speed),
          lowStockThreshold: Number(f.lowStock),
          preparationNotice: f.notice.trim(),
        },
      })
      onSaved(updated)
      setF(fields(updated))
      setSaved(true)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function change(next: typeof f) {
    setSaved(false)
    setError(null)
    setF(next)
  }
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => change({ ...f, [k]: e.target.value })

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <section className="pref-row">
          <header>
            <h2><Store /> Dados da loja</h2>
            <p>O horário de Brasília define quando a loja aparece como aberta.</p>
          </header>
          <div className="pref-fields pref-hours">
            <label className="field">
              <span>Nome da papelaria</span>
              <input required maxLength={80} value={f.storeName} onChange={set('storeName')} />
            </label>
            <label className="field">
              <span>Abre às</span>
              <input required type="number" min={0} max={23} value={f.openHour} onChange={set('openHour')} />
            </label>
            <label className="field">
              <span>Fecha às</span>
              <input required type="number" min={1} max={24} value={f.closeHour} onChange={set('closeHour')} />
            </label>
          </div>
        </section>
        <section className="pref-row">
          <header>
            <h2><Warehouse /> Loja virtual</h2>
            <p>Defina as condições de entrega e quando destacar as últimas unidades.</p>
          </header>
          <div className="pref-fields">
            <label className="field">
              <span>Frete grátis a partir de (R$)</span>
              <input required inputMode="decimal" pattern="[0-9]{1,9}([,.][0-9]{1,2})?" title="Use um valor como 150,00" value={f.free} onChange={set('free')} />
            </label>
            <label className="field">
              <span>Estoque baixo (unidades)</span>
              <input required type="number" min={0} max={999} value={f.lowStock} onChange={set('lowStock')} />
              <small>Use 0 para ocultar o alerta.</small>
            </label>
            <label className="field wide">
              <span>Aviso de preparo e envio</span>
              <textarea rows={2} maxLength={200} value={f.notice} onChange={set('notice')} placeholder="Informe o prazo de envio dos pedidos" />
              <small>Exibido na loja e na confirmação do pedido. Deixe em branco para ocultar.</small>
            </label>
          </div>
        </section>
        <section className="pref-row">
          <header>
            <h2><Box /> Maquete 3D</h2>
            <p>Os pagamentos dos personagens ficam fora do faturamento.</p>
          </header>
          <div className="pref-fields">
            <label className="field">
              <span>Velocidade do simulador</span>
              <input type="number" required min={0} max={20} step={0.5} value={f.speed} onChange={set('speed')} />
              <small>Use 0 para pausar ou 1 para o ritmo normal.</small>
            </label>
            <div className="pref-actions">
              {dirty && <button type="button" className="btn" onClick={() => change(original)}>Desfazer</button>}
              <button className="btn btn-primary" disabled={!dirty}><Save size={17} />{busy ? 'Salvando…' : 'Salvar alterações'}</button>
            </div>
          </div>
        </section>
      </fieldset>
      {error && <Notice kind="error">{error}</Notice>}
      {saved && <Notice kind="success">Configurações salvas.</Notice>}
    </form>
  )
}

function RegionModal({ region, onClose, onSaved }: { region: ShippingRegion | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: region?.name ?? '',
    states: region?.states ?? '',
    cepFrom: region?.cepFrom ?? '',
    cepTo: region?.cepTo ?? '',
    price: region ? (region.priceCents / 100).toFixed(2).replace('.', ',') : '',
    active: region?.active ?? true,
    sortOrder: String(region?.sortOrder ?? 10),
  })
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }))

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const body = {
      name: f.name,
      states: f.states.replace(/\s/g, ''),
      cepFrom: f.cepFrom.replace(/\D/g, ''),
      cepTo: f.cepTo.replace(/\D/g, ''),
      priceCents: Math.round(Number(f.price.replace(',', '.')) * 100),
      active: f.active,
      sortOrder: Number(f.sortOrder),
    }
    try {
      if (region) await api(`/api/admin/shipping-regions/${region.id}`, { method: 'PUT', body })
      else await api('/api/admin/shipping-regions', { method: 'POST', body })
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  async function remove() {
    if (!region || !confirm(`Remover a região "${region.name}"?`)) return
    try {
      await api(`/api/admin/shipping-regions/${region.id}`, { method: 'DELETE' })
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Modal title={region ? 'Editar região' : 'Nova região de frete'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        {error && <Notice kind="error">{error}</Notice>}
        <label className="field">
          <span>Nome</span>
          <input required value={f.name} onChange={set('name')} maxLength={80} />
        </label>
        <label className="field">
          <span>UFs atendidas (ex.: SP,RJ)</span>
          <input value={f.states} onChange={set('states')} maxLength={120} placeholder="SP,RJ,MG" />
        </label>
        <div className="form-grid">
          <label className="field">
            <span>CEP inicial (opcional)</span>
            <input value={f.cepFrom} onChange={set('cepFrom')} placeholder="01000000" />
          </label>
          <label className="field">
            <span>CEP final (opcional)</span>
            <input value={f.cepTo} onChange={set('cepTo')} placeholder="09999999" />
          </label>
          <label className="field">
            <span>Valor do frete (R$)</span>
            <input required inputMode="decimal" value={f.price} onChange={set('price')} />
          </label>
          <label className="field">
            <span>Ordem de avaliação</span>
            <input type="number" value={f.sortOrder} onChange={set('sortOrder')} />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
          <span>Região ativa</span>
        </label>
        <div className="row">
          <button className="btn btn-primary">Salvar</button>
          {region && (
            <button type="button" className="btn btn-danger" onClick={remove}>
              Remover
            </button>
          )}
        </div>
      </form>
    </Modal>
  )
}
