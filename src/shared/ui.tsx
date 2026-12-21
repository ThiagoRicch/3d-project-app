import { useCallback, useEffect, useRef, useState, type DependencyList, type ReactNode } from 'react'
import { catalogPhoto, type PhotoProduct } from './productPhotos'
import { errorMessage } from '../api/client'

/** Busca dados e controla carregando/erro. `reload()` refaz a busca. */
export function useFetch<T>(fn: () => Promise<T>, deps: DependencyList, enabled = true) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const fnRef = useRef(fn)
  fnRef.current = fn
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled
  const run = useCallback(() => {
    if (!enabledRef.current) return
    setLoading(true)
    setError(null)
    fnRef
      .current()
      .then((d) => setData(d))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false))
  }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(run, [...deps, enabled])
  return { data, error, loading, reload: run, setData }
}

export function Notice({ kind = 'info', children }: { kind?: 'info' | 'error' | 'success' | 'warn'; children: ReactNode }) {
  return (
    <div className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}

export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className="spinner" role="status">
      <span className="spinner-dot" /> {label}
    </div>
  )
}

/** A foto enviada pela loja tem prioridade sobre a ilustração do catálogo. */
export function ProductArt({ product, size = 'card' }: { product: PhotoProduct; size?: 'card' | 'large' | 'thumb' | 'list' }) {
  const [failed, setFailed] = useState<string[]>([])
  const src = [product.imageUrl, catalogPhoto(product)].find((url) => url && !failed.includes(url))
  const className = `art art-${size}`
  if (!src) return <span className={`${className} art-missing`}>Sem foto</span>
  return (
    <img
      className={className}
      src={src}
      alt={product.name}
      loading={size === 'large' ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed((urls) => [...urls, src])}
    />
  )
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const label: Record<string, string> = {
    PENDING_PAYMENT: 'Aguardando pagamento',
    PAID: 'Pago',
    PREPARED: 'Preparado',
    SHIPPED: 'Postado',
    DELIVERED: 'Entregue',
    CANCELLED: 'Cancelado',
  }
  return <span className={`badge badge-${status.toLowerCase()}`}>{label[status] ?? status}</span>
}
