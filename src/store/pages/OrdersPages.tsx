import { useStoreInfo } from '../../shared/useStoreInfo'
import { PackageOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { api, errorMessage } from '../../api/client'
import type { OrderView } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { formatBRL, formatDateTime, STATUS_LABEL } from '../../lib/format'
import { Notice, Spinner, StatusBadge, useFetch } from '../../shared/ui'

export function OrdersPage() {
  const { user, loading } = useAuth()
  const { data, error, loading: busy } = useFetch(() => api<OrderView[]>('/api/orders'), [user?.id], !!user)
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/entrar?next=/pedidos" replace />
  return (
    <div className="stack-lg">
      <h1>Meus pedidos</h1>
      {error && <Notice kind="error">{error}</Notice>}
      {busy && !data && <Spinner />}
      {data && data.length === 0 && (
        <div className="empty card">
          <div className="empty-icon"><PackageOpen size={40}/></div>
          <p>Você ainda não fez nenhum pedido.</p>
          <Link className="btn btn-primary" to="/">
            Ver produtos
          </Link>
        </div>
      )}
      <div className="stack">
        {data?.map((o) => (
          <Link key={o.id} to={`/pedidos/${o.id}`} className="card order-row">
            <div>
              <strong>Pedido #{o.id}</strong>
              <div className="muted">{formatDateTime(o.createdAt)}</div>
            </div>
            <div className="muted">{o.items.reduce((n, i) => n + i.quantity, 0)} item(ns)</div>
            <StatusBadge status={o.status} />
            <strong>{formatBRL(o.totalCents)}</strong>
          </Link>
        ))}
      </div>
    </div>
  )
}

function useCountdown(iso: string | null) {
  const [left, setLeft] = useState(0)
  useEffect(() => {
    if (!iso) return
    const tick = () => setLeft(Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000)))
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [iso])
  return left
}

export function OrderDetailPage() {
  const info = useStoreInfo()
  const { id } = useParams()
  const { user, loading } = useAuth()
  const { data: order, error, loading: busy, setData, reload } = useFetch(() => api<OrderView>(`/api/orders/${id}`), [id, user?.id], !!user)
  const [actionError, setActionError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const left = useCountdown(order?.status === 'PENDING_PAYMENT' ? order.expiresAt : null)

  // enquanto aguarda pagamento, confere o status de tempos em tempos
  useEffect(() => {
    if (order?.status !== 'PENDING_PAYMENT') return
    const t = setInterval(reload, 15000)
    return () => clearInterval(t)
  }, [order?.status, reload])

  if (loading) return <Spinner />
  if (!user) return <Navigate to={`/entrar?next=/pedidos/${id}`} replace />
  if (busy && !order) return <Spinner />
  if (error || !order) return <Notice kind="error">{error ?? 'Pedido não encontrado.'}</Notice>

  async function act(path: string) {
    setWorking(true)
    setActionError(null)
    try {
      setData(await api<OrderView>(`/api/orders/${id}${path}`, { method: 'POST' }))
    } catch (e) {
      setActionError(errorMessage(e))
    } finally {
      setWorking(false)
    }
  }

  const a = order.address
  return (
    <div className="stack-lg">
      <p className="muted">
        <Link to="/pedidos">← Meus pedidos</Link>
      </p>
      <div className="row row-between">
        <h1>Pedido #{order.id}</h1>
        <StatusBadge status={order.status} />
      </div>
      {actionError && <Notice kind="error">{actionError}</Notice>}

      {order.status === 'PENDING_PAYMENT' && (
        <section className="card stack">
          <h2>Pague para confirmar seu pedido</h2>
          <p>
            Reservamos seus itens por mais <strong>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</strong>. Depois disso o pedido é cancelado
            automaticamente.
          </p>
          {order.payment?.method === 'PIX' && order.payment.pixCode && (
            <>
              <p className="muted">Código Pix (copia e cola):</p>
              <code className="secret">{order.payment.pixCode}</code>
            </>
          )}
          {order.payment?.simulated ? (
            <>
              <Notice kind="info">Este é um ambiente de demonstração: use o botão abaixo para simular a aprovação do pagamento.</Notice>
              <div className="row">
                <button className="btn btn-primary" disabled={working} onClick={() => act('/payment/simulate')}>
                  Simular pagamento aprovado
                </button>
                <button className="btn" disabled={working} onClick={() => act('/cancel')}>
                  Cancelar pedido
                </button>
              </div>
            </>
          ) : (
            <button className="btn" disabled={working} onClick={() => act('/cancel')}>
              Cancelar pedido
            </button>
          )}
        </section>
      )}

      {order.status === 'PAID' && <Notice kind="success">Pagamento confirmado! {info?.preparationNotice}</Notice>}
      {order.status === 'SHIPPED' && (
        <Notice kind="success">
          Seu pedido foi postado{order.shippingMethod ? ` via ${order.shippingMethod}` : ''}.{order.trackingCode && <> Código de rastreio: <strong>{order.trackingCode}</strong></>}
        </Notice>
      )}
      {order.status === 'CANCELLED' && <Notice kind="warn">Pedido cancelado. {order.cancelReason}</Notice>}

      <div className="two-col">
        <section className="card stack">
          <h2>Itens</h2>
          {order.items.map((i) => (
            <div className="sum-row" key={i.productId}>
              <span>
                {i.quantity}× {i.name}
              </span>
              <span>{formatBRL(i.quantity * i.unitPriceCents)}</span>
            </div>
          ))}
          <hr />
          <div className="sum-row">
            <span>Subtotal</span>
            <span>{formatBRL(order.subtotalCents)}</span>
          </div>
          <div className="sum-row">
            <span>Frete ({order.shippingRegion})</span>
            <span>{order.shippingCents === 0 ? 'Grátis' : formatBRL(order.shippingCents)}</span>
          </div>
          <div className="sum-row sum-total">
            <span>Total ({order.paymentMethod === 'PIX' ? 'Pix' : 'Cartão'})</span>
            <strong>{formatBRL(order.totalCents)}</strong>
          </div>
        </section>
        <section className="card stack">
          <h2>Entrega</h2>
          <address>
            {a.recipient}
            <br />
            {a.street}, {a.number} {a.complement && `— ${a.complement}`}
            <br />
            {a.district} · {a.city}/{a.state}
            <br />
            CEP {a.cep.replace(/(\d{5})(\d{3})/, '$1-$2')}
          </address>
          <h2>Acompanhamento</h2>
          <ol className="timeline">
            {order.history.map((h, i) => (
              <li key={i}>
                <strong>{STATUS_LABEL[h.status] ?? h.status}</strong>
                <span className="muted"> · {formatDateTime(h.at)}</span>
                {h.note && <div className="muted small">{h.note}</div>}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}
