import { useStoreInfo } from '../../shared/useStoreInfo'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api/client'
import type { Product } from '../../api/types'
import { formatBRL } from '../../lib/format'
import { Notice, ProductArt, Spinner, useFetch } from '../../shared/ui'
import { useCart } from '../CartContext'

export function ProductPage() {
  const info = useStoreInfo()
  const { id } = useParams()
  const nav = useNavigate()
  const cart = useCart()
  const [qty, setQty] = useState(1)
  const { data: p, error, loading } = useFetch(() => api<Product>(`/api/catalog/products/${id}`, { auth: false }), [id])

  if (loading) return <Spinner />
  if (error || !p) return <Notice kind="error">{error ?? 'Produto não encontrado.'}</Notice>
  const out = p.stock <= 0

  return (
    <div className="stack-lg">
      <p className="muted">
        <Link to="/">Início</Link> › <Link to={`/?categoria=${p.categorySlug}`}>{p.categoryName}</Link> › {p.name}
      </p>
      <div className="product-detail card">
        <ProductArt product={p} size="large" />
        <div className="stack">
          <h1>{p.name}</h1>
          <p className="muted">Código: {p.sku}</p>
          <p className="price price-big">{formatBRL(p.priceCents)}</p>
          <p>{p.description}</p>
          {out ? (
            <Notice kind="warn">Produto esgotado no momento.</Notice>
          ) : (
            <>
              <p className="muted">{p.stock <= (info?.lowStockThreshold ?? 5) ? `Restam apenas ${p.stock} unidade(s).` : 'Em estoque.'}</p>
              <div className="row">
                <label className="field field-inline">
                  <span>Quantidade</span>
                  <input type="number" min={1} max={Math.min(50, p.stock)} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(Math.min(50, p.stock), Number(e.target.value) || 1)))} />
                </label>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    cart.add(p, qty)
                    nav('/carrinho')
                  }}
                >
                  Adicionar ao carrinho
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
