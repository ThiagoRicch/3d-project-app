import { Trash2, ShoppingCart } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { formatBRL } from '../../lib/format'
import { Notice, ProductArt } from '../../shared/ui'
import { useStoreInfo } from '../../shared/useStoreInfo'
import { useCart } from '../CartContext'

export function CartPage() {
  const cart = useCart()
  const info = useStoreInfo()
  const nav = useNavigate()

  if (cart.lines.length === 0) {
    return (
      <div className="empty card">
        <div className="empty-icon"><ShoppingCart size={40}/></div>
        <h2>Seu carrinho está vazio</h2>
        <p className="muted">Que tal dar uma olhada nos nossos produtos?</p>
        <Link to="/" className="btn btn-primary">
          Ver produtos
        </Link>
      </div>
    )
  }

  const threshold = info?.freeShippingThresholdCents ?? 0
  const missing = threshold > 0 ? Math.max(0, threshold - cart.subtotalCents) : 0

  return (
    <div className="cart-layout">
      <section className="card stack">
        <h1>Carrinho</h1>
        {cart.lines.map((l) => (
          <div className="cart-line" key={l.productId}>
            <ProductArt product={l} size="thumb" />
            <div className="cart-line-info">
              <Link to={`/produto/${l.productId}`}>{l.name}</Link>
              <span className="muted">{formatBRL(l.priceCents)} cada</span>
            </div>
            <div className="qty">
              <button aria-label="Diminuir" onClick={() => cart.setQuantity(l.productId, l.quantity - 1)}>
                −
              </button>
              <span>{l.quantity}</span>
              <button aria-label="Aumentar" onClick={() => cart.setQuantity(l.productId, l.quantity + 1)} disabled={l.quantity >= Math.min(50, l.maxStock)}>
                +
              </button>
            </div>
            <strong className="line-total">{formatBRL(l.priceCents * l.quantity)}</strong>
            <button className="icon-btn" aria-label={`Remover ${l.name}`} onClick={() => cart.remove(l.productId)}>
              <Trash2 size={18}/>
            </button>
          </div>
        ))}
      </section>
      <aside className="card stack summary">
        <h2>Resumo</h2>
        <div className="sum-row">
          <span>Subtotal</span>
          <strong>{formatBRL(cart.subtotalCents)}</strong>
        </div>
        <p className="muted">O frete é calculado no checkout, de acordo com o seu CEP.</p>
        {threshold > 0 &&
          (missing > 0 ? (
            <Notice>Faltam {formatBRL(missing)} para ganhar frete grátis!</Notice>
          ) : (
            <Notice kind="success">Você ganhou frete grátis!</Notice>
          ))}
        {info?.checkoutEnabled === false ? (
          <Notice kind="warn">
            As compras online ainda não estão disponíveis. Esta é uma versão de demonstração da loja.
          </Notice>
        ) : (
          <button className="btn btn-primary btn-block" onClick={() => nav('/checkout')}>
            Ir para o pagamento
          </button>
        )}
        <button className="link-btn" onClick={cart.clear}>
          Esvaziar carrinho
        </button>
      </aside>
    </div>
  )
}
