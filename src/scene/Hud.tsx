import { ChartPoint } from '../shared/ChartPoint'
import {
  Activity,
  ArrowUpRight,
  Banknote,
  Building2,
  ChevronDown,
  Clock3,
  CloudRain,
  Cloud,
  CloudMoon,
  CloudSun,
  CloudOff,
  PanelRightOpen,
  PanelRightClose,
  CreditCard,
  History,
  Package,
  Pause,
  Play,
  Scan,
  PanelsTopLeft,
  SlidersHorizontal,
  Store,
  Sun,
  Trophy,
  UserRound,
  Moon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Archetype, Section, Today } from '../api/types'
import type { LiveStatus } from '../api/sse'
import { formatBRL } from '../lib/format'
import { formatHour, phaseName } from './dayNight'
import type { Crowd } from './crowd'
import { clock, currentHour, isRainingNow, isStoreOpenNow, sceneStore, useSceneSettings } from './sceneState'

export interface FeedItem {
  id: number
  text: string
  tone: 'counter' | 'online'
  at: number
}

/** Hora que a cena mostra (atualiza 4x por segundo, sem re-renderizar a cena 3D). */
function useClock() {
  const [h, setH] = useState(currentHour())
  useEffect(() => {
    const t = setInterval(() => setH(currentHour()), 250)
    return () => clearInterval(t)
  }, [])
  return h
}

function SplitBar({
  a,
  b,
  colorA,
  colorB,
  labelA,
  labelB,
  centsA,
  centsB,
  title,
}: {
  a: number
  b: number
  colorA: string
  colorB: string
  labelA: string
  labelB: string
  centsA: number
  centsB: number
  title: string
}) {
  const total = a + b
  const pa = total ? (a / total) * 100 : 0
  return (
    <ChartPoint className="split-chart" label={title} count={total} cents={centsA + centsB} details={[
      { label: labelA, cents: centsA, color: colorA },
      { label: labelB, cents: centsB, color: colorB },
    ]}>
      <div className="split" aria-hidden="true">
        <i style={{ width: `${pa}%`, background: colorA }} />
        <i style={{ width: `${total ? 100 - pa : 0}%`, background: colorB }} />
      </div>
      <div className="legend">
        <span>
          <i className="dot" style={{ background: colorA }} />
          {labelA}
        </span>
        <span>
          <i className="dot" style={{ background: colorB }} />
          {labelB}
        </span>
      </div>
    </ChartPoint>
  )
}

function weatherIcon(raining: boolean, code: number, night: boolean) {
  if (raining) return CloudRain
  if (code < 0) return CloudOff
  if (code >= 3) return Cloud
  if (code > 0) return night ? CloudMoon : CloudSun
  return night ? Moon : Sun
}

export function Hud({
  summary,
  stats,
  feed,
  status,
  crowd,
}: {
  summary: { open: boolean; toggle: () => void }
  stats: Today | null
  feed: FeedItem[]
  status: LiveStatus
  crowd: Crowd
}) {
  const s = useSceneSettings()
  const hour = useClock()
  const open = isStoreOpenNow()
  const raining = isRainingNow()
  const night = hour < s.sunrise || hour > s.sunset
  const code = s.rainMode === 'auto' ? s.weatherCode : 0
  const WeatherIcon = weatherIcon(raining, code, night)
  const summaryLabel = summary.open ? 'Fechar resumo de hoje' : 'Abrir resumo de hoje'
  const top = stats?.topProducts ?? []
  return (
    <>
      <header className="scene-header">
        <span className="hours" role="status" data-open={open}>
          {open ? 'Aberto' : 'Fechado'}
        </span>
        <div className="conditions">
          <span title={phaseName(hour, s.sunrise, s.sunset)}>
            <Clock3 />
            {formatHour(hour)} {s.clockMode === 'real' ? (s.weatherLocation ? '· ' + s.weatherLocation : '') : '· Simulação'}
          </span>
          <span
            title={
              s.rainMode !== 'auto'
                ? 'Simulação'
                : s.weatherSource === 'cache-antigo'
                  ? 'Última estimativa disponível'
                  : code < 0
                    ? undefined
                    : 'Estimativa do Open-Meteo'
            }
          >
            <WeatherIcon />
            {s.rainMode === 'auto'
              ? code === 1 && night
                ? 'poucas nuvens'
                : s.weatherLabel
              : raining
                ? 'Com chuva'
                : 'Sem chuva'}
            {s.temperatureC !== null && s.rainMode === 'auto' ? ' · ' + Math.round(s.temperatureC) + '°C' : ''}
          </span>
        </div>
        <button
          type="button"
          className="summary-toggle"
          title={summaryLabel}
          aria-label={summaryLabel}
          aria-expanded={summary.open}
          aria-controls="today-summary"
          onClick={summary.toggle}
        >
          {summary.open ? <PanelRightClose /> : <PanelRightOpen />}
          <span>Resumo</span>
        </button>
      </header>
      <aside className="stats" id="today-summary" inert={!summary.open} aria-label="Resumo de hoje">
        <div className="row row-between">
          <h2>Resumo de hoje</h2>
          <span className={status === 'online' ? 'live connected' : 'live'}>
            {status === 'online' ? 'Ao vivo' : status === 'connecting' ? 'Conectando' : 'Reconectando'}
          </span>
        </div>
        <section>
          <h3>
            <Banknote /> Vendas
          </h3>
          <strong className="revenue">{stats ? formatBRL(stats.totalCents) : '—'}</strong>
          <div className="muted">
            {stats ? stats.totalCount + (stats.totalCount === 1 ? ' venda' : ' vendas') : 'Carregando…'}
          </div>
          {stats && (
            <SplitBar
              title="Canais de venda"
              centsA={stats.counter.revenueCents}
              centsB={stats.online.revenueCents}
              a={stats.counter.count}
              b={stats.online.count}
              colorA="var(--counter)"
              colorB="var(--online)"
              labelA={'Balcão ' + stats.counter.count}
              labelB={'Online ' + stats.online.count}
            />
          )}
        </section>
        <section>
          <h3>
            <CreditCard /> Pagamentos
          </h3>
          {stats ? (
            <SplitBar
              title="Pagamentos"
              centsA={stats.payment.pixCents}
              centsB={stats.payment.cardCents}
              a={stats.payment.pixCount}
              b={stats.payment.cardCount}
              colorA="var(--pix)"
              colorB="var(--credit)"
              labelA={'Pix ' + stats.payment.pixCount}
              labelB={'Cartão ' + stats.payment.cardCount}
            />
          ) : (
            '—'
          )}
        </section>
        <section>
          <h3>
            <Trophy /> Mais vendidos
          </h3>
          {top.length === 0 && <div className="muted">Ainda sem vendas.</div>}
          {top.slice(0, 3).map((p, i) => (
            <div className="rank" key={i}>
              <b>{i + 1}</b>
              <span>{p.name}</span>
              <strong>{p.units}</strong>
            </div>
          ))}
        </section>
        <Link className="pending-link" to="/admin/pedidos">
          <Package /> Pedidos a preparar <b>{stats?.ordersToPrepare ?? '—'}</b>
          <ArrowUpRight />
        </Link>
        <section>
          <h3>
            <Activity /> Atividade recente
          </h3>
          {!feed.length && <div className="muted">Aguardando novos eventos…</div>}
          {feed.slice(0, 5).map((f) => (
            <div className="sale" key={f.id}>
              {f.text}
            </div>
          ))}
        </section>
      </aside>
      <div className="view-tools">
        {(
          [
            ['Loja', Store],
            ['Fachada', PanelsTopLeft],
            ['Bairro', Building2],
            ['Balcão', UserRound],
          ] as const
        ).map(([view, Icon]) => (
          <button
            key={view}
            aria-pressed={s.view === view}
            onClick={() => sceneStore.set({ view, cameraRevision: s.cameraRevision + 1 })}
          >
            <Icon />
            {view}
          </button>
        ))}
        <button
          title="Centralizar câmera"
          aria-label="Centralizar câmera"
          onClick={() => sceneStore.set({ cameraRevision: s.cameraRevision + 1 })}
        >
          <Scan />
        </button>
      </div>
      <DebugPanel crowd={crowd} />
    </>
  )
}

const PRESETS: [string, number | 'sunset' | 'sunrise'][] = [
  ['Madrugada', 3],
  ['Amanhecer', 'sunrise'],
  ['Manhã', 9.5],
  ['Tarde', 15],
  ['Entardecer', 'sunset'],
  ['Noite', 21.5],
]

const SECTIONS: Section[] = ['notebooks', 'pens', 'art', 'office', 'bags']
const ARCHETYPES: Archetype[] = ['STUDENT', 'PARENT', 'PROFESSIONAL', 'ARTIST']

function DebugPanel({ crowd }: { crowd: Crowd }) {
  const s = useSceneSettings()
  const [open, setOpen] = useState(false)
  const hour = useClock()
  const storeOpen = hour >= s.openHour && hour < s.closeHour

  function setHour(h: number) {
    clock.manualHour = h
    sceneStore.set({ clockMode: 'manual', playing: false })
  }
  function spawn(method: 'PIX' | 'CARD' | null) {
    const arch = ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)]
    const secs = [...SECTIONS].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 3))
    crowd.request(
      method
        ? { kind: 'customer', archetype: arch, sections: secs, method, totalCents: 4990 }
        : { kind: 'visitor', archetype: 'CURIOUS', sections: secs },
    )
  }

  return (
    <div className="simulation">
      <button className="simulation-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <SlidersHorizontal /> Simulação <ChevronDown />
      </button>
      {open && (
        <div className="simulation-panel">
          <label>
            Hora: {formatHour(hour)} {s.clockMode === 'manual' ? '(teste)' : '(real)'}
            <input
              type="range"
              min={0}
              max={23.99}
              step={0.05}
              value={hour}
              onChange={(e) => setHour(Number(e.target.value))}
            />
          </label>
          <div className="row">
            {PRESETS.map(([label, h]) => {
              const target = h === 'sunset' ? s.sunset : h === 'sunrise' ? s.sunrise + 0.3 : h
              // roxo = o horário de teste escolhido; some ao arrastar a barra, acelerar o dia ou voltar à hora real
              const selected = s.clockMode === 'manual' && !s.playing && Math.abs(hour - target) < 0.03
              return (
                <button key={label} className={selected ? 'on' : ''} aria-pressed={selected} onClick={() => setHour(target)}>
                  {label}
                </button>
              )
            })}
          </div>
          <div className="row">
            <button
              className={s.playing && s.clockMode === 'manual' ? 'on' : ''}
              onClick={() => sceneStore.set({ clockMode: 'manual', playing: !s.playing })}
            >
              {s.playing && s.clockMode === 'manual' ? (
                <>
                  {' '}
                  <Pause /> Pausar
                </>
              ) : (
                <>
                  <Play /> Acelerar dia
                </>
              )}
            </button>
            <button
              onClick={() => sceneStore.set({ clockMode: 'real', playing: false })}
              className={s.clockMode === 'real' ? 'on' : ''}
            >
              <History /> Hora real
            </button>
          </div>
          <label>
            Velocidade do dia: {s.minutesPerSecond} min/s
            <input
              type="range"
              min={2}
              max={120}
              step={2}
              value={s.minutesPerSecond}
              onChange={(e) => sceneStore.set({ minutesPerSecond: Number(e.target.value) })}
            />
          </label>
          <div className="row">
            <span className="sub">Chuva:</span>
            {(['auto', 'on', 'off'] as const).map((m) => (
              <button key={m} className={s.rainMode === m ? 'on' : ''} onClick={() => sceneStore.set({ rainMode: m })}>
                {m === 'auto' ? 'Automática' : m === 'on' ? 'Ligada' : 'Desligada'}
              </button>
            ))}
          </div>
          <div className="row">
            <span className="sub">Simular visita</span>
            <button disabled={!storeOpen} onClick={() => spawn('PIX')}>Compra no Pix</button>
            <button disabled={!storeOpen} onClick={() => spawn('CARD')}>Compra no cartão</button>
            <button disabled={!storeOpen} onClick={() => spawn(null)}>Visita sem compra</button>
          </div>
          {!storeOpen && (
            <p className="sub" role="status">
              Loja fechada ({s.openHour}h às {s.closeHour}h): ninguém entra, só os veículos circulam.
            </p>
          )}
          <label style={{ flexDirection: 'row', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={s.decorativeVisitors}
              onChange={(e) => sceneStore.set({ decorativeVisitors: e.target.checked })}
            />
            Visitantes automáticos
          </label>
        </div>
      )}
    </div>
  )
}
