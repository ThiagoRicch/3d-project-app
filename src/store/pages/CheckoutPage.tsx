import { useStoreInfo } from '../../shared/useStoreInfo'
import { LockKeyhole } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { api, ApiError, errorMessage } from '../../api/client'
import type { OrderView, PaymentMethod, Quote } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { formatBRL, maskCep, onlyDigits } from '../../lib/format'
import { Notice, Spinner } from '../../shared/ui'
import { useCart } from '../CartContext'

const UFS = ['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO']

export function CheckoutPage() {
  const info = useStoreInfo()
  const { user, loading } = useAuth()
  const cart = useCart()
  const nav = useNavigate()

  const [form, setForm] = useState({ recipient: user?.name ?? '', cep: '', street: '', number: '', complement: '', district: '', city: '', state: 'SP' })
  const [method, setMethod] = useState<PaymentMethod>('PIX')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // uma chave por tentativa: se o cliente clicar duas vezes, o servidor devolve o mesmo pedido
  const idemKey = useRef(crypto.randomUUID())
  // depois de pedir o carrinho esvazia; não podemos "voltar ao carrinho" nesse momento
  const placed = useRef(false)

  useEffect(() => {
    if (user && !form.recipient) setForm((f) => ({ ...f, recipient: user.name }))
  }, [user, form.recipient])

  const cepDigits = onlyDigits(form.cep)
  useEffect(() => {
    setQuote(null)
    setQuoteError(null)
    if (cepDigits.length !== 8 || cart.lines.length === 0) return
    const t = setTimeout(() => {
      api<Quote>('/api/shipping/quote', { method: 'POST', auth: false, body: { cep: cepDigits, state: form.state, subtotalCents: cart.subtotalCents } })
        .then(setQuote)
        .catch((e) => setQuoteError(errorMessage(e)))
    }, 300)
    return () => clearTimeout(t)
  }, [cepDigits, form.state, cart.subtotalCents, cart.lines.length])

  const total = useMemo(() => cart.subtotalCents + (quote?.shippingCents ?? 0), [cart.subtotalCents, quote])

  if (loading) return <Spinner />
  if (info?.checkoutEnabled === false)
    return (
      <div className="stack">
        <Notice kind="warn">
          As compras online ainda não estão disponíveis. Esta é uma versão de demonstração da loja.
        </Notice>
        <Link to="/carrinho">← Voltar ao carrinho</Link>
      </div>
    )
  if (!user) return <Navigate to="/entrar?next=/checkout" replace />
  if (user.role !== 'CUSTOMER') return <Notice kind="warn">A conta da loja não faz compras. Entre com uma conta de cliente para testar o checkout.</Notice>
  if (cart.lines.length === 0 && !placed.current) return <Navigate to="/carrinho" replace />

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!quote) {
      setError('Informe um CEP válido para calcular o frete.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const order = await api<OrderView>('/api/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey.current },
        body: {
          items: cart.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
          address: { ...form, cep: cepDigits, complement: form.complement || null },
          paymentMethod: method,
        },
      })
      placed.current = true
      nav(`/pedidos/${order.id}`, { replace: true })
      cart.clear()
    } catch (err) {
      setError(errorMessage(err))
      if (err instanceof ApiError && err.status === 409) idemKey.current = crypto.randomUUID()
      setBusy(false)
    }
  }

  return (
    <form className="cart-layout" onSubmit={submit}>
      <section className="card stack">
        <h1>Entrega e pagamento</h1>
        <h2>Endereço de entrega</h2>
        <div className="form-grid">
          <label className="field span2">
            <span>Nome de quem recebe</span>
            <input required value={form.recipient} onChange={set('recipient')} maxLength={120} autoComplete="name" />
          </label>
          <label className="field">
            <span>CEP</span>
            <input required inputMode="numeric" value={form.cep} onChange={(e) => setForm((f) => ({ ...f, cep: maskCep(e.target.value) }))} placeholder="00000-000" autoComplete="postal-code" />
          </label>
          <label className="field">
            <span>Estado</span>
            <select value={form.state} onChange={set('state')}>
              {UFS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </label>
          <label className="field span2">
            <span>Rua</span>
            <input required value={form.street} onChange={set('street')} maxLength={160} autoComplete="address-line1" />
          </label>
          <label className="field">
            <span>Número</span>
            <input required value={form.number} onChange={set('number')} maxLength={20} />
          </label>
          <label className="field">
            <span>Complemento</span>
            <input value={form.complement} onChange={set('complement')} maxLength={80} />
          </label>
          <label className="field">
            <span>Bairro</span>
            <input required value={form.district} onChange={set('district')} maxLength={80} />
          </label>
          <label className="field">
            <span>Cidade</span>
            <input required value={form.city} onChange={set('city')} maxLength={80} autoComplete="address-level2" />
          </label>
        </div>
        {quoteError && <Notice kind="error">{quoteError}</Notice>}

        <h2>Forma de pagamento</h2>
        <div className="pay-options">
          <label className={`pay-option ${method === 'PIX' ? 'on' : ''}`}>
            <input type="radio" name="pay" checked={method === 'PIX'} onChange={() => setMethod('PIX')} />
            <strong>Pix</strong>
            <span className="muted">Aprovação na hora</span>
          </label>
          <label className={`pay-option ${method === 'CARD' ? 'on' : ''}`}>
            <input type="radio" name="pay" checked={method === 'CARD'} onChange={() => setMethod('CARD')} />
            <strong>Cartão</strong>
            <span className="muted">Crédito ou débito</span>
          </label>
        </div>
        <Notice kind="info">
          <LockKeyhole size={16}/> Ambiente de demonstração: o pagamento é simulado e <strong>nenhum dado de cartão é coletado</strong>. Num ambiente real o cartão é digitado direto no
          provedor de pagamento, nunca passa pelo nosso servidor.
        </Notice>
      </section>

      <aside className="card stack summary">
        <h2>Resumo do pedido</h2>
        {cart.lines.map((l) => (
          <div key={l.productId} className="sum-row">
            <span>
              {l.quantity}× {l.name}
            </span>
            <span>{formatBRL(l.quantity * l.priceCents)}</span>
          </div>
        ))}
        <hr />
        <div className="sum-row">
          <span>Subtotal</span>
          <span>{formatBRL(cart.subtotalCents)}</span>
        </div>
        <div className="sum-row">
          <span>Frete {quote ? `(${quote.regionName})` : ''}</span>
          <span>{quote ? (quote.freeShipping ? 'Grátis' : formatBRL(quote.shippingCents)) : '—'}</span>
        </div>
        {quote && !quote.freeShipping && quote.missingForFreeCents > 0 && <p className="muted">Faltam {formatBRL(quote.missingForFreeCents)} para frete grátis.</p>}
        <div className="sum-row sum-total">
          <span>Total</span>
          <strong>{formatBRL(total)}</strong>
        </div>
        {error && <Notice kind="error">{error}</Notice>}
        <button className="btn btn-primary btn-block" disabled={busy || !quote}>
          {busy ? 'Enviando…' : 'Fazer pedido'}
        </button>
        <p className="muted small">
          {info?.preparationNotice} <Link to="/carrinho">Voltar ao carrinho</Link>
        </p>
      </aside>
    </form>
  )
}
