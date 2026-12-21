import { usePanel } from '../../shared/appearance'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../api/client'
import { connectLiveEvents, type LiveStatus } from '../../api/sse'
import type { Archetype, Environment, LiveEvent, Section, Today } from '../../api/types'
import { formatBRL, SECTION_LABEL } from '../../lib/format'
import { parseHHMM } from '../../scene/dayNight'
import { Crowd } from '../../scene/crowd'
import { Hud, type FeedItem } from '../../scene/Hud'
import { Scene } from '../../scene/Scene'
import { isStoreOpenNow, sceneStore, useSceneSettings } from '../../scene/sceneState'
import { useStoreInfo } from '../../shared/useStoreInfo'

/** Garoa cai fraca, chuva média, tempestade forte (códigos WMO do Open-Meteo). */
function rainLevelOf(e: Environment): number {
  if (!e.raining) return 0
  const c = e.weatherCode
  if (c >= 95 || c === 65 || c === 67 || c === 82) return 1
  if (c >= 61 || c === 80 || c === 81) return 0.75
  return 0.5
}

const SECTIONS: Section[] = ['notebooks', 'pens', 'art', 'office', 'bags']

/**
 * Tela de gerenciamento: a maquete 3D da papelaria + painel de números no canto.
 * Cada venda do balcão que chega em tempo real vira um cliente andando, pagando e saindo com a sacola.
 */
export default function ManagementPage() {
  const crowd = useMemo(() => new Crowd(), [])
  const [stats, setStats] = useState<Today | null>(null)
  const [feed, setFeed] = useState<FeedItem[]>([])
  const [status, setStatus] = useState<LiveStatus>('connecting')
  const settings = useSceneSettings()
  const storeInfo = useStoreInfo()
  const summary = usePanel('summary')
  const refetchTimer = useRef<number | undefined>(undefined)
  const welcomed = useRef(false)
  const feedId = useRef(1)

  // nome e horário da loja vêm da mesma fonte das outras telas: trocou nas Configurações, o letreiro 3D acompanha
  useEffect(() => {
    if (storeInfo) sceneStore.set({ storeName: storeInfo.name, openHour: storeInfo.openHour, closeHour: storeInfo.closeHour })
  }, [storeInfo])

  // clima, nascer/pôr do sol e horário da loja (atualiza a cada 2 min; a API guarda em cache)
  useEffect(() => {
    let alive = true
    const load = () =>
      api<Environment>('/api/admin/environment')
        .then(async (e) => {
          if (!alive) return
          // Compatibilidade local enquanto a API em execução ainda não envia o bairro.
          if (import.meta.env.DEV && !e.location) {
            const { localForecast } = await import('../../scene/localForecast')
            e = await localForecast(e)
            if (!alive) return
          }
          sceneStore.set({
            apiRaining: e.raining,
            apiRainLevel: rainLevelOf(e),
            sunrise: parseHHMM(e.sunrise, 5.5),
            sunset: parseHHMM(e.sunset, 18.5),
            openHour: e.openHour,
            closeHour: e.closeHour,
            offsetMs: new Date(e.now).getTime() - Date.now(),
            storeName: e.storeName,
            weatherLocation: e.location,
            weatherCode: e.weatherCode,
            weatherLabel: e.description,
            temperatureC: e.temperatureC,
            weatherSource: e.source,
          })
          if (!welcomed.current && sceneStore.get().decorativeVisitors && isStoreOpenNow()) {
            welcomed.current = true
            crowd.welcomeVisitors()
          }
        })
        .catch(() => {
          if (alive)
            sceneStore.set({
              apiRaining: false,
              apiRainLevel: 0,
              weatherCode: -1,
              weatherLabel: 'clima indisponível',
              temperatureC: null,
              weatherSource: '',
            })
        })
    void load()
    const t = setInterval(load, 120000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [crowd])

  // números do painel
  const loadStats = useMemo(
    () => () =>
      api<Today>('/api/admin/stats/today')
        .then(setStats)
        .catch(() => undefined),
    [],
  )
  useEffect(() => {
    void loadStats()
    const t = setInterval(loadStats, 30000)
    return () => clearInterval(t)
  }, [loadStats])

  // tempo real: cada evento da API vira gente na maquete
  useEffect(() => {
    const scheduleRefetch = () => {
      window.clearTimeout(refetchTimer.current)
      refetchTimer.current = window.setTimeout(loadStats, 1200)
    }
    const stop = connectLiveEvents((e: LiveEvent) => {
      if (e.type === 'counter_sale') {
        const d = e.data
        crowd.request({
          kind: 'customer',
          archetype: d.archetype,
          sections: [...new Set(d.items.map((i) => i.section))],
          method: d.paymentMethod,
          totalCents: d.totalCents,
        })
        setFeed((f) =>
          [
            {
              id: feedId.current++,
              tone: 'counter' as const,
              at: Date.now(),
              text: `Simulação 3D · ${formatBRL(d.totalCents)} · ${d.paymentMethod === 'PIX' ? 'Pix' : 'cartão'}`,
            },
            ...f,
          ].slice(0, 12),
        )
        // Pagamentos da maquete são apenas visuais. Os totais vêm exclusivamente da API.
      } else if (e.type === 'visitor') {
        crowd.request({ kind: 'visitor', archetype: e.data.archetype, sections: e.data.sections })
      } else if (e.type === 'order_paid') {
        setFeed((f) =>
          [
            {
              id: feedId.current++,
              tone: 'online' as const,
              at: Date.now(),
              text: `Pedido online #${e.data.orderId} · ${formatBRL(e.data.totalCents)}`,
            },
            ...f,
          ].slice(0, 12),
        )
        scheduleRefetch()
      } else if (e.type === 'order_status') {
        scheduleRefetch()
      }
    }, setStatus)
    return () => {
      stop()
      window.clearTimeout(refetchTimer.current)
    }
  }, [crowd, loadStats])

  // clientes que só olham: deixam a loja viva mesmo quando as vendas são espaçadas
  useEffect(() => {
    let alive = true
    let timer: number
    const next = () => {
      timer = window.setTimeout(
        () => {
          if (!alive) return
          const s = sceneStore.get()
          if (s.decorativeVisitors && isStoreOpenNow() && crowd.customerCount() < 7) {
            const secs = [...SECTIONS].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 2))
            const archs: Archetype[] = ['CURIOUS', 'STUDENT', 'PARENT', 'ARTIST']
            crowd.request({ kind: 'decor', archetype: archs[Math.floor(Math.random() * archs.length)], sections: secs })
          }
          next()
        },
        7000 + Math.random() * 9000,
      )
    }
    next()
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [crowd])

  return (
    <div
      className={summary.open ? 'stage' : 'stage summary-hidden'}
      aria-label={`Maquete 3D da ${settings.storeName}. Seções: ${SECTIONS.map((s) => SECTION_LABEL[s]).join(', ')}.`}
    >
      <Scene crowd={crowd} boxes={stats?.ordersToPrepare ?? 0} storeName={settings.storeName} />
      <Hud summary={summary} stats={stats} feed={feed} status={status} crowd={crowd} />
    </div>
  )
}
