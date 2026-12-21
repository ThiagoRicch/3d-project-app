import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { formatBRL } from '../lib/format'
import './charts.css'

type Detail = { label: string; cents: number; color: string }

interface PointProps {
  className: string
  label: string
  cents: number
  count: number
  details?: Detail[]
  children: ReactNode
}

export function ChartPoint({ className, label, cents, count, details = [], children }: PointProps) {
  const [open, setOpen] = useState(false)
  const point = useRef<HTMLDivElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const sales = count + (count === 1 ? ' venda' : ' vendas')
  const summary = [label, formatBRL(cents), sales, ...details.map(d => d.label + ' ' + formatBRL(d.cents))]

  // O portal fica fora de painéis com rolagem e dos contêineres da cena 3D.
  useLayoutEffect(() => {
    if (!open) return
    function position() {
      if (!point.current || !tip.current) return
      const rect = point.current.getBoundingClientRect()
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) return setOpen(false)
      const el = tip.current
      const x = rect.left + rect.width / 2 - el.offsetWidth / 2
      const y = rect.top - el.offsetHeight - 10
      el.style.left = Math.max(10, Math.min(x, window.innerWidth - el.offsetWidth - 10)) + 'px'
      el.style.top = Math.max(10, Math.min(y >= 10 ? y : rect.bottom + 10, window.innerHeight - el.offsetHeight - 10)) + 'px'
    }
    position()
    window.addEventListener('scroll', position, true)
    return () => window.removeEventListener('scroll', position, true)
  }, [open, label, cents, count])

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    function outside(e: Event) {
      if (e.type === 'pointerover' && !(e.target as Element).closest('.chart-point')) return
      if (!point.current?.contains(e.target as Node)) close()
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('pointerover', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', outside)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerover', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('resize', close)
    }
  }, [open])

  return (
    <div
      ref={point}
      tabIndex={0}
      role="img"
      className={className + ' chart-point'}
      aria-label={summary.join(', ')}
      data-active={open || undefined}
      onPointerEnter={(e) => { if (e.pointerType !== 'touch') setOpen(true) }}
      onPointerDown={() => setOpen(true)}
      onPointerLeave={(e) => { if (e.pointerType !== 'touch') setOpen(false) }}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && createPortal(
        <div ref={tip} role="tooltip" className="chart-tooltip">
          <div className="tip-header"><span>{label}</span><span>{sales}</span></div>
          <strong>{formatBRL(cents)}</strong>
          {details.map((d) => (
            <div key={d.label} className="tip-detail">
              <span><i className="dot" style={{ background: d.color }} />{d.label}</span>
              <b>{formatBRL(d.cents)}</b>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  )
}
