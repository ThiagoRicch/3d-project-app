import { useStoreInfo } from '../shared/useStoreInfo'
import { Check, ShoppingBag } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Product } from '../api/types'
import { formatBRL } from '../lib/format'
import { ProductArt } from '../shared/ui'
import { useCart } from './CartContext'

export function ProductCard({ p }: { p: Product }) {
  const info = useStoreInfo()
  const cart = useCart()
  const [added, setAdded] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const out = p.stock <= 0

  useEffect(() => () => window.clearTimeout(timer.current), [])

  function add() {
    cart.add(p)
    setAdded(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAdded(false), 1500)
  }

  return (
    <article className="card product-card">
      <Link to={`/produto/${p.id}`} className="product-link">
        <div className="pc-media">
          <ProductArt product={p} />
          {out ? (
            <span className="tag tag-out pc-badge">Esgotado</span>
          ) : p.stock <= (info?.lowStockThreshold ?? 5) ? (
            <span className="tag tag-low pc-badge">Restam {p.stock}</span>
          ) : null}
        </div>
        <span className="pc-cat">{p.categoryName}</span>
        <h3>{p.name}</h3>
      </Link>
      <div className="pc-foot">
        <span className="price">{formatBRL(p.priceCents)}</span>
        <button
          type="button"
          className={`pc-add ${added ? 'is-added' : ''}`}
          disabled={out}
          onClick={add}
          aria-label={out ? `${p.name} indisponível` : added ? `${p.name} adicionado ao carrinho` : `Adicionar ${p.name} ao carrinho`}
        >
          {added ? <Check size={16} strokeWidth={2.4} /> : <ShoppingBag size={16} />}
          <span className="pc-add-label">{out ? 'Indisponível' : added ? 'Adicionado' : 'Adicionar'}</span>
        </button>
      </div>
    </article>
  )
}
