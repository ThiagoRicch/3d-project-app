import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import type { Product } from '../api/types'
import { ProductCard } from './ProductCard'

/** Faixa horizontal de produtos com setas (e arrastar/rolar no celular). */
export function ProductRail({ title, subtitle, to, items }: { title: string; subtitle?: string; to: string; items: Product[] }) {
  const track = useRef<HTMLDivElement>(null)

  function scroll(dir: 1 | -1) {
    const el = track.current
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85 })
  }

  return (
    <section aria-label={title}>
      <div className="sf-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        <div className="sf-head-actions">
          <Link to={to} className="sf-more">
            Ver todos <ArrowRight size={16} />
          </Link>
          <button type="button" className="sf-round" onClick={() => scroll(-1)} aria-label="Ver produtos anteriores">
            <ChevronLeft size={18} />
          </button>
          <button type="button" className="sf-round" onClick={() => scroll(1)} aria-label="Ver mais produtos">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="sf-rail-track" ref={track}>
        {items.map((p) => (
          <ProductCard key={p.id} p={p} />
        ))}
      </div>
    </section>
  )
}
