import { ArrowUpRight, Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { HeroPaper } from './HeroPaper'

export interface HeroSlide {
  id: string
  tone: 'aurora' | 'notebooks' | 'art' | 'bags'
  eyebrow: string
  /** Nome curto, usado na miniatura. */
  label: string
  title: string
  cta: { label: string; to: string }
  /** Segundo botão. Se começar com "#", rola até aquele trecho da página. */
  cta2?: { label: string; to: string }
  image: string
}

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function onReducedChange(update: () => void) {
  reduced.addEventListener('change', update)
  return () => reduced.removeEventListener('change', update)
}

function scrollToId(to: string, smooth: boolean) {
  document.getElementById(to.slice(1))?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
}

/**
 * Destaque de abertura da vitrine, em tela cheia, com a faixa de miniaturas logo abaixo.
 * O foco de teclado nos links preserva o slide. Os controles fixos continuam permitindo a troca automática.
 */
export function HeroCarousel({ slides, section, aside }: { slides: HeroSlide[]; section?: string; aside?: ReactNode }) {
  const n = slides.length
  const selected = slides.findIndex((slide) => slide.id === section)
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [linkFocused, setLinkFocused] = useState(false)
  const [visible, setVisible] = useState(() => !document.hidden)
  const [inView, setInView] = useState(true)
  const viewport = useRef<HTMLDivElement>(null)
  const reduce = useSyncExternalStore(onReducedChange, () => reduced.matches)
  const active = Math.min(index, n - 1)
  const playing = n > 1 && visible && inView && !reduce && !paused && !linkFocused

  const drag = useRef<number | null>(null)
  const swiped = useRef(false)

  function go(k: number) {
    setIndex(((k % n) + n) % n)
  }

  useEffect(() => {
    setIndex(Math.max(0, selected))
  }, [selected])

  // Ao ler os resultados, mantém a miniatura do destaque selecionado.
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      const latest = entries[entries.length - 1]
      setInView(latest.intersectionRatio >= 0.45)
    }, { threshold: 0.45 })
    if (viewport.current) observer.observe(viewport.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const syncVisibility = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', syncVisibility)
    return () => document.removeEventListener('visibilitychange', syncVisibility)
  }, [])

  return (
    <div className="hero-wrap">
      <section
        className="hero-carousel"
        aria-roledescription="carousel"
        aria-label="Destaques da loja"
      >
        <div
          ref={viewport}
          className="hc-viewport"
          aria-live={playing ? 'off' : 'polite'}
          onFocus={(e) => setLinkFocused(e.target.matches(':focus-visible'))}
          onBlur={() => setLinkFocused(false)}
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            drag.current = e.clientX
            swiped.current = false
          }}
          onPointerUp={(e) => {
            if (drag.current === null) return
            const dx = e.clientX - drag.current
            drag.current = null
            if (Math.abs(dx) > 60) {
              swiped.current = true
              go(active + (dx < 0 ? 1 : -1))
            }
          }}
          onPointerCancel={() => (drag.current = null)}
          onClickCapture={(e) => {
            if (swiped.current) {
              e.preventDefault()
              e.stopPropagation()
              swiped.current = false
            }
          }}
        >
          {slides.map((s, k) => {
            const Title = k === 0 ? 'h1' : 'h2'
            return (
              <article
                key={s.id}
                className={`hc-slide hc-tone-${s.tone} ${k === active ? 'is-active' : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label={`${k + 1} de ${n}`}
                inert={k !== active}
              >
                <HeroPaper />
                <div className="hc-inner">
                  <div className="hc-art" aria-hidden="true">
                    <img className="hc-photo" src={s.image} alt="" draggable={false} fetchPriority={k === 0 ? 'high' : 'low'} />
                  </div>
                  <div className="hc-copy">
                    <span className="hc-eyebrow">{s.eyebrow}</span>
                    <Title className="hc-title">{s.title}</Title>
                    <div className="hc-actions">
                      <Link to={s.cta.to} className="hc-btn hc-btn-solid">
                        {s.cta.label} <ArrowUpRight size={18} aria-hidden="true" />
                      </Link>
                      {s.cta2 &&
                        (s.cta2.to.startsWith('#') ? (
                          <a
                            href={s.cta2.to}
                            className="hc-btn hc-btn-ghost"
                            onClick={(e) => {
                              e.preventDefault()
                              scrollToId(s.cta2!.to, !reduce)
                            }}
                          >
                            {s.cta2.label}
                          </a>
                        ) : (
                          <Link to={s.cta2.to} className="hc-btn hc-btn-ghost">
                            {s.cta2.label}
                          </Link>
                        ))}
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>

        {n > 1 && (
          <div className="hc-controls">
            {!reduce && (
              <button
                type="button"
                className="hc-pause"
                onClick={() => setPaused(!paused)}
                aria-label={paused ? 'Retomar troca automática' : 'Pausar troca automática'}
              >
                {paused ? <Play size={15} fill="currentColor" /> : <Pause size={15} fill="currentColor" />}
              </button>
            )}
            <div className="hc-dots">
              {slides.map((s, k) => (
                <button
                  key={s.id}
                  type="button"
                  className="hc-dot"
                  aria-label={`Ir para o destaque ${k + 1}: ${s.label}`}
                  aria-current={k === active}
                  onClick={() => go(k)}
                >
                  <span className="hc-dot-pill">
                    {/* A própria barra marca o tempo restante, inclusive depois de uma pausa. */}
                    {k === active && (
                      <span
                        className={`hc-dot-fill ${playing ? '' : 'is-still'}`}
                        onAnimationEnd={() => go(active + 1)}
                      />
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="hc-rail">
        {n > 1 && (
          <ul className="hc-thumbs" aria-label="Escolher destaque">
            {slides.map((s, k) => (
              <li key={s.id}>
                <button
                  type="button"
                  className={`hc-thumb hc-tone-${s.tone} ${k === active ? 'is-on' : ''}`}
                  aria-label={`Ver destaque: ${s.label}`}
                  aria-current={k === active}
                  onClick={() => {
                    go(k)
                    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
                  }}
                >
                  <img className="hc-thumb-photo" src={s.image} alt="" fetchPriority="low" />
                  <span className="hc-thumb-label">{s.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {aside}
      </div>
    </div>
  )
}
