import { Check, Printer, Truck, CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { api, errorMessage } from '../../api/client'
import type { OrderStatus, OrderView, Page } from '../../api/types'
import { formatBRL, formatDateTime, STATUS_LABEL } from '../../lib/format'
import { Modal, Notice, Spinner, StatusBadge, useFetch } from '../../shared/ui'

type Tab = 'prepare' | 'all'

export function OrdersAdminPage() {
  const [tab, setTab] = useState<Tab>('prepare')
  const [filter, setFilter] = useState<'' | OrderStatus>('')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState<OrderView | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const prepare = useFetch(() => api<OrderView[]>('/api/admin/orders/to-prepare'), [])
  const all = useFetch(() => api<Page<OrderView>>(`/api/admin/orders?page=${page}&size=15${filter ? `&status=${filter}` : ''}`), [page, filter])

  const reload = () => {
    prepare.reload()
    all.reload()
  }

  async function bulk() {
    setError(null)
    try {
      const r = await api<{ prepared: number }>('/api/admin/orders/bulk-prepare', { method: 'POST' })
      setMsg(`${r.prepared} pedido(s) marcados como preparados.`)
      reload()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <div className="stack-lg">
      <div className="row row-between">
        <div>
          <h1>Pedidos da loja virtual</h1>
          <p className="muted">Os pedidos pagos aguardam o seu preparo no fim do expediente. Você marca cada etapa e informa o rastreio.</p>
        </div>
      </div>
      <div className="tabs">
        <button className={`tab ${tab === 'prepare' ? 'on' : ''}`} onClick={() => setTab('prepare')}>
          A preparar {prepare.data ? `(${prepare.data.length})` : ''}
        </button>
        <button className={`tab ${tab === 'all' ? 'on' : ''}`} onClick={() => setTab('all')}>
          Todos os pedidos
        </button>
      </div>
      {msg && <Notice kind="success">{msg}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}

      {tab === 'prepare' && (
        <section className="stack">
          {prepare.loading && !prepare.data && <Spinner />}
          {prepare.data && prepare.data.length === 0 && <Notice>Nenhum pedido pago esperando preparo.</Notice>}
          {prepare.data && prepare.data.length > 0 && (
            <div className="row">
              <button className="btn btn-primary" onClick={bulk}>
                <Check size={16}/> Marcar todos como preparados
              </button>
              <button className="btn" onClick={() => window.print()}>
                <Printer size={16}/> Imprimir lista
              </button>
            </div>
          )}
          {prepare.data?.map((o) => (
            <article key={o.id} className="card stack print-card">
              <div className="row row-between">
                <strong>
                  Pedido #{o.id} — {o.customerName}
                </strong>
                <span className="muted">Pago em {formatDateTime(o.paidAt)}</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                {o.items.map((i) => (
                  <li key={i.productId}>
                    {i.quantity}× {i.name}
                  </li>
                ))}
              </ul>
              <div className="muted small">
                Enviar para: {o.address.recipient} — {o.address.street}, {o.address.number} {o.address.complement ?? ''} · {o.address.district} · {o.address.city}/{o.address.state} · CEP {o.address.cep}
              </div>
              <div className="row no-print">
                <button className="btn btn-small" onClick={() => setOpen(o)}>
                  Detalhes
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {tab === 'all' && (
        <section className="card stack">
          <div className="row">
            <label className="field field-inline">
              <span>Status</span>
              <select
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value as '' | OrderStatus)
                  setPage(0)
                }}
              >
                <option value="">Todos</option>
                {Object.entries(STATUS_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {all.loading && !all.data && <Spinner />}
          {all.error && <Notice kind="error">{all.error}</Notice>}
          {all.data && (
            <>
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Cliente</th>
                    <th>Criado</th>
                    <th>Status</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {all.data.items.map((o) => (
                    <tr key={o.id} className="clickable" onClick={() => setOpen(o)}>
                      <td>{o.id}</td>
                      <td>{o.customerName}</td>
                      <td>{formatDateTime(o.createdAt)}</td>
                      <td>
                        <StatusBadge status={o.status} />
                      </td>
                      <td className="num">{formatBRL(o.totalCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {all.data.items.length === 0 && <p className="muted">Nenhum pedido encontrado.</p>}
              <div className="pager">
                <button className="btn" disabled={page <= 0} onClick={() => setPage(page - 1)}>
                  ←
                </button>
                <span>
                  Página {all.data.page + 1} de {Math.max(1, all.data.totalPages)}
                </span>
                <button className="btn" disabled={page + 1 >= all.data.totalPages} onClick={() => setPage(page + 1)}>
                  →
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {open && (
        <OrderModal
          order={open}
          onClose={() => setOpen(null)}
          onChanged={(o) => {
            setOpen(o)
            reload()
          }}
        />
      )}
    </div>
  )
}

function OrderModal({ order, onClose, onChanged }: { order: OrderView; onClose: () => void; onChanged: (o: OrderView) => void }) {
  const [tracking, setTracking] = useState(order.trackingCode ?? '')
  const [method, setMethod] = useState(order.shippingMethod ?? 'Correios')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function change(status: OrderStatus, extra: Record<string, string> = {}) {
    setBusy(true)
    setError(null)
    try {
      onChanged(await api<OrderView>(`/api/admin/orders/${order.id}/status`, { method: 'POST', body: { status, ...extra } }))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const a = order.address
  const canCancel = ['PENDING_PAYMENT', 'PAID', 'PREPARED'].includes(order.status)
  return (
    <Modal title={`Pedido #${order.id}`} onClose={onClose} wide>
      <div className="stack">
        <div className="row row-between">
          <StatusBadge status={order.status} />
          <span className="muted">
            {order.customerName} · {order.customerEmail}
          </span>
        </div>
        {error && <Notice kind="error">{error}</Notice>}
        <div className="two-col">
          <div className="stack">
            <h3>Itens</h3>
            {order.items.map((i) => (
              <div className="sum-row" key={i.productId}>
                <span>
                  {i.quantity}× {i.name}
                </span>
                <span>{formatBRL(i.quantity * i.unitPriceCents)}</span>
              </div>
            ))}
            <div className="sum-row">
              <span>Frete ({order.shippingRegion})</span>
              <span>{formatBRL(order.shippingCents)}</span>
            </div>
            <div className="sum-row sum-total">
              <span>Total ({order.paymentMethod === 'PIX' ? 'Pix' : 'Cartão'})</span>
              <strong>{formatBRL(order.totalCents)}</strong>
            </div>
          </div>
          <div className="stack">
            <h3>Entrega</h3>
            <address>
              {a.recipient}
              <br />
              {a.street}, {a.number} {a.complement ?? ''}
              <br />
              {a.district} · {a.city}/{a.state}
              <br />
              CEP {a.cep}
            </address>
            {order.trackingCode && (
              <p>
                Rastreio: <strong>{order.trackingCode}</strong> ({order.shippingMethod})
              </p>
            )}
            <h3>Histórico</h3>
            <ul className="muted small" style={{ margin: 0, paddingLeft: '1.1rem' }}>
              {order.history.map((h, i) => (
                <li key={i}>
                  {STATUS_LABEL[h.status]} · {formatDateTime(h.at)} · {h.actor}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <hr />
        {order.status === 'PAID' && (
          <button className="btn btn-primary" disabled={busy} onClick={() => change('PREPARED')}>
            <Check size={16}/> Marcar como preparado
          </button>
        )}
        {order.status === 'PREPARED' && (
          <div className="stack">
            <div className="form-grid">
              <label className="field">
                <span>Forma de envio</span>
                <input value={method} onChange={(e) => setMethod(e.target.value)} maxLength={40} placeholder="Correios, motoboy, retirada…" />
              </label>
              <label className="field">
                <span>Código de rastreio (opcional)</span>
                <input value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={60} />
              </label>
            </div>
            <button className="btn btn-primary" disabled={busy} onClick={() => change('SHIPPED', { trackingCode: tracking, shippingMethod: method })}>
              <Truck size={16}/> Marcar como postado
            </button>
          </div>
        )}
        {order.status === 'SHIPPED' && (
          <button className="btn btn-primary" disabled={busy} onClick={() => change('DELIVERED')}>
            <CircleCheck size={16}/> Marcar como entregue
          </button>
        )}
        {canCancel && (
          <div className="stack">
            <label className="field">
              <span>Cancelar pedido (informe o motivo; o estoque volta)</span>
              <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={160} placeholder="Ex.: cliente desistiu" />
            </label>
            <div>
              <button className="btn btn-danger" disabled={busy || !reason.trim()} onClick={() => change('CANCELLED', { note: reason })}>
                Cancelar pedido
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
