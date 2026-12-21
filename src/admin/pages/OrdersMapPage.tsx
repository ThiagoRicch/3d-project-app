import 'mapbox-gl/dist/mapbox-gl.css'
import './ordersMap.css'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import { ArrowLeft, Box, ChevronDown, ChevronUp, Hand, LoaderCircle, LocateFixed, Maximize2, MapPin, Minimize2, Orbit, RotateCcw, RotateCw, Scan, SlidersHorizontal, X } from 'lucide-react'
import mapboxgl from 'mapbox-gl'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, api } from '../../api/client'
import type { Environment } from '../../api/types'
import { formatBRL } from '../../lib/format'
import { Notice, Spinner } from '../../shared/ui'
import {
  type Appearance, type LightChoice, type Look, type MapTheme, type SkyClock,
  DEFAULT_APPEARANCE, DEFAULT_CLOCK, LIGHT_LABEL, PRESET,
  clockFromEnvironment, isDarkLook, loadAppearance, lookFor, saveAppearance,
} from '../map/appearance'
import { CAM_3D, MAX_PITCH, enableOrbit } from '../map/camera'
import { orderTip } from '../map/orderTip'
import { BRAZIL_BOUNDS, boundsOf, loadCountry, loadMunicipalities, loadMunicipalityNames, loadStates, maskAround } from '../map/geo'
import { type OriginData, cityKey, loadOrigins } from '../map/origins'
import { STATE_BY_CODE, STATE_BY_UF } from '../map/states'

type Fc = FeatureCollection<Geometry, { codarea: string }>
type Bounds = [[number, number], [number, number]]
type Expr = mapboxgl.ExpressionSpecification

interface Boot {
  origins: OriginData
  country: Fc
  states: Fc
}

interface PeriodUsage {
  openings: number
  limit: number
  resetsAt: string
}
interface Usage {
  enabled: boolean
  daily: PeriodUsage
  monthly: PeriodUsage
}
interface MapSession {
  accessToken: string
  expiresAt: string
  usage: Usage
}

// ---------------------------------------------------------------------------
// Aparência: o mapa-base é o Mapbox Standard original; por cima, só um tom de destaque
// nos lugares que têm pedidos. O texto acompanha a iluminação escolhida (claro à noite).
// ---------------------------------------------------------------------------
const LILAC = '#a06dd8'
const TEXT = {
  light: { label: '#1d1d1f', halo: '#ffffff', line: '#4a4f57' },
  dark: { label: '#ffffff', halo: '#000000', line: '#d5d9df' },
}

/**
 * Modelo 3D: quanto mais pedidos, mais alto. A altura segue a raiz quadrada (sem isso São Paulo
 * "esmaga" os outros estados) e é só para ver a hierarquia: não é uma escala em metros reais.
 */
const STATE_MIN_H = 60_000
const STATE_MAX_H = 700_000
/** 0 (menos pedidos) a 1 (o estado/cidade com mais pedidos). */
const ratio = (orders: number, max: number) => (orders > 0 ? Math.sqrt(orders / Math.max(1, max)) : 0)
const stateHeight = (r: number) => (r > 0 ? STATE_MIN_H + (STATE_MAX_H - STATE_MIN_H) * r : 0)
/** Dentro de um estado a altura acompanha a largura dele (senão as cidades ficariam minúsculas ou gigantes). */
const cityHeight = (r: number, widthM: number) => (r > 0 ? widthM * (0.03 + 0.09 * r) : 0)
const metersWide = (b: Bounds) => (b[1][0] - b[0][0]) * 111_320 * Math.cos((((b[0][1] + b[1][1]) / 2) * Math.PI) / 180)
const HOVER = ['boolean', ['feature-state', 'hover'], false] as Expr

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }
const FIT = { top: 28, bottom: 28, left: 28, right: 28 }

function pad(b: Bounds, k: number): Bounds {
  const dx = (b[1][0] - b[0][0]) * k
  const dy = (b[1][1] - b[0][1]) * k
  return [[b[0][0] - dx, b[0][1] - dy], [b[1][0] + dx, b[1][1] + dy]]
}

/**
 * Configuração do mapa-base. Dentro de um estado os nomes de cidades vêm da nossa camada
 * (com a contagem de pedidos), então os do mapa-base saem para não duplicar.
 */
function basemapConfig(a: Appearance, look: Look, inState: boolean) {
  return {
    lightPreset: PRESET[look],
    theme: a.theme,
    showPlaceLabels: a.labels && !inState,
    showPointOfInterestLabels: false,
    showTransitLabels: false,
    showRoadLabels: false,
  }
}

/**
 * "Tarde": o Mapbox só tem dawn/day/dusk/night. A tarde é o preset "day" com o sol baixo no poente e luz quente,
 * trocando as luzes do estilo; ao sair dela as luzes originais voltam.
 */
const AFTERNOON_LIGHTS = [
  { id: 'ambient', type: 'ambient', properties: { color: '#ffe6c8', intensity: 0.5 } },
  { id: 'directional', type: 'directional', properties: { direction: [250, 52], color: '#ffbe7d', intensity: 0.9, 'cast-shadows': true, 'shadow-intensity': 0.8 } },
] as unknown as Parameters<mapboxgl.Map['setLights']>[0]

function applyLights(c: Ctx, map: mapboxgl.Map, look: Look) {
  if (look === 'afternoon') {
    c.baseLights ??= map.getLights()
    map.setLights(AFTERNOON_LIGHTS)
  } else if (c.baseLights !== null) {
    map.setLights(c.baseLights)
    c.baseLights = null
  }
}

const fmt = new Intl.NumberFormat('pt-BR')
const fmtDate = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

// ---------------------------------------------------------------------------

interface Ctx {
  map: mapboxgl.Map | null
  /** O estilo terminou de carregar e as camadas existem (o mapa pode ser recriado pelo React). */
  loaded: boolean
  popup: mapboxgl.Popup | null
  selected: string | null
  maxState: number
  maxCity: number
  fitSeq: number
  dark: boolean
  /** Luzes originais do Mapbox Standard, guardadas enquanto o visual "Tarde" está ligado. */
  baseLights: ReturnType<mapboxgl.Map['getLights']> | null
  view3D: boolean
  clearHover: () => void
  cityFeatures: Feature<Geometry, { code: string; key: string; name: string; orders: number; revenue: number; h: number; r: number }>[]
}

function zoomToCity(c: Ctx, city: Ctx['cityFeatures'][number], origins: OriginData) {
  const map = c.map
  const uf = c.selected
  if (!map || !uf) return
  const b = boundsOf([city])
  const p = city.properties
  map.stop()
  map.once('moveend', () => {
    if (c.map !== map || c.selected !== uf) return
    const content = orderTip(p.name, uf, p.orders, p.revenue, origins.byUf.get(uf)?.orders ?? 0, true)
    c.popup?.setLngLat([(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2]).setDOMContent(content).addTo(map)
  })
  map.fitBounds(b, { padding: 70, maxZoom: 9.5, bearing: map.getBearing(), pitch: map.getPitch(), duration: 700 })
}

export default function OrdersMapPage() {
  const [boot, setBoot] = useState<Boot | null>(null)
  const [error, setError] = useState<string | null>(null)

  // abertura do mapa (limite de aberturas controlado pela API)
  const [usage, setUsage] = useState<Usage | null>(null)
  const [usageError, setUsageError] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)
  const [session, setSession] = useState<{ token: string; expiresAt: number } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [ready, setReady] = useState(false)
  const [selectedUf, setSelectedUf] = useState<string | null>(null)
  const [cities, setCities] = useState<{ status: 'idle' | 'loading' | 'ok' | 'error'; total: number }>({ status: 'idle', total: 0 })

  // botões do mapa
  const [panelOpen, setPanelOpen] = useState(false)
  const [view3D, setView3D] = useState(false)
  const [panMode, setPanMode] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [appearance, setAppearance] = useState<Appearance>(loadAppearance)
  const [clock, setClock] = useState<SkyClock>(DEFAULT_CLOCK)
  const [tick, setTick] = useState(() => Date.now())

  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const ctx = useRef<Ctx>({ map: null, loaded: false, popup: null, selected: null, maxState: 1, maxCity: 1, fitSeq: 0, dark: false, baseLights: null, view3D: false, clearHover: () => undefined, cityFeatures: [] })

  const look = lookFor(appearance.light, clock, tick)
  const mapDark = isDarkLook(look)
  const lookRef = useRef({ appearance, look, mapDark })
  lookRef.current = { appearance, look, mapDark }

  // 1) Dados que não gastam cota: pedidos por origem + geometria do país e dos estados (IBGE).
  useEffect(() => {
    let alive = true
    Promise.all([loadOrigins(), loadCountry(), loadStates()])
      .then(([origins, country, states]) => alive && setBoot({ origins, country, states }))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : 'Não foi possível carregar o mapa do Brasil.'))
    return () => {
      alive = false
    }
  }, [])

  // 2) Cota de aberturas (só consulta: não gasta nenhuma).
  const refreshUsage = useCallback(async () => {
    try {
      setUsage(await api<Usage>('/api/admin/map/usage'))
      setUsageError(null)
    } catch (e) {
      setUsageError(e instanceof Error ? e.message : 'Não consegui consultar a cota do mapa.')
    }
  }, [])
  useEffect(() => {
    void refreshUsage()
  }, [refreshUsage])

  const closeMap = useCallback((why?: string) => {
    setSession(null)
    setSelectedUf(null)
    setPanelOpen(false)
    setView3D(false)
    setPanMode(false)
    setNotice(why ?? null)
    if (document.fullscreenElement) void document.exitFullscreen()
    void refreshUsage()
  }, [refreshUsage])

  /** Abrir = reservar uma abertura na API (dia e mês). Recarregar a página ou mexer no mapa não gasta outra. */
  const openMap = async () => {
    if (opening || session) return
    setOpening(true)
    setNotice(null)
    try {
      const s = await api<MapSession>('/api/admin/map/sessions', { method: 'POST' })
      setUsage(s.usage)
      setSession({ token: s.accessToken, expiresAt: new Date(s.expiresAt).getTime() })
    } catch (e) {
      setNotice(e instanceof ApiError || e instanceof Error ? e.message : 'Não foi possível abrir o mapa.')
      void refreshUsage()
    } finally {
      setOpening(false)
    }
  }

  // O Mapbox pode cobrar outra carga depois de 12 h com o mapa aberto: fecha um pouco antes.
  useEffect(() => {
    if (!session) return
    const expire = () => closeMap('O mapa foi fechado por tempo aberto. Abra de novo para continuar.')
    const left = session.expiresAt - Date.now()
    if (left <= 0) return expire()
    const t = setTimeout(expire, left)
    const check = () => session.expiresAt - Date.now() <= 0 && expire()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    return () => {
      clearTimeout(t)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
    }
  }, [session, closeMap])

  // 3) "Hora atual": mesma fonte da maquete 3D (hora, nascer e pôr do sol da API). Reavalia a cada minuto.
  useEffect(() => {
    if (!session) return
    let alive = true
    const load = () =>
      api<Environment>('/api/admin/environment')
        .then((e) => alive && setClock(clockFromEnvironment(e)))
        .catch(() => undefined)
    void load()
    const poll = setInterval(load, 10 * 60_000)
    const minute = setInterval(() => setTick(Date.now()), 60_000)
    setTick(Date.now())
    return () => {
      alive = false
      clearInterval(poll)
      clearInterval(minute)
    }
  }, [session])

  /** Pinta as camadas conforme a iluminação e os valores máximos. */
  const paint = useCallback(() => {
    const { map } = ctx.current
    if (!map || !ctx.current.loaded) return
    const t = TEXT[lookRef.current.mapDark ? 'dark' : 'light']
    const bg = stageRef.current ? getComputedStyle(stageRef.current).backgroundColor : '#fff'
    map.setPaintProperty('mask', 'fill-color', bg)
    map.setPaintProperty('states-line', 'line-color', t.line)
    map.setPaintProperty('cities-line', 'line-color', t.line)
    for (const id of ['states-label', 'cities-label', 'cities-label-minor']) {
      map.setPaintProperty(id, 'text-color', t.label)
      map.setPaintProperty(id, 'text-halo-color', t.halo)
    }
  }, [])

  /** Enquadra e "trava" a câmera nesse recorte (o usuário só passeia dentro dele). */
  const fitLocked = useCallback((bounds: Bounds, duration: number, after?: () => void) => {
    const c = ctx.current
    const map = c.map
    if (!map) return
    const seq = ++c.fitSeq
    map.stop()
    const bearing = c.view3D ? map.getBearing() : 0
    const pitch = c.view3D ? map.getPitch() : 0
    map.setMaxBounds(null as unknown as Bounds)
    map.setMinZoom(null)
    if (!map.getContainer().clientWidth || !map.getContainer().clientHeight) return
    // O recorte plano define os limites. A orientação do usuário fica independente deles.
    const camera = map.cameraForBounds(bounds, { padding: FIT, pitch: 0, bearing: 0 })
    if (!camera?.center || camera.zoom == null) return
    const zoom = camera.zoom
    const halfWidth = 180 * map.getContainer().clientWidth / (512 * 2 ** zoom)
    const center = mapboxgl.LngLat.convert(camera.center)
    const halfHeight = halfWidth * map.getContainer().clientHeight / map.getContainer().clientWidth
    map.once('moveend', () => {
      if (seq !== c.fitSeq) return
      map.setMinZoom(Math.max(0, zoom - 0.15))
      map.setMaxBounds(pad([
        [center.lng - halfWidth, Math.max(-80, center.lat - halfHeight)],
        [center.lng + halfWidth, Math.min(80, center.lat + halfHeight)],
      ], 0.12))
      after?.()
    })
    map.easeTo({ center, bearing, pitch, zoom: zoom + (c.view3D ? CAM_3D.closer : 0), duration })
  }, [])

  // 4) Cria o mapa quando os dados chegam e uma abertura foi reservada.
  useEffect(() => {
    if (!boot || !session || !canvasRef.current) return
    const c = ctx.current
    const { origins, country, states } = boot

    const stateData: FeatureCollection = {
      type: 'FeatureCollection',
      features: states.features.map((f) => {
        const st = STATE_BY_CODE.get(f.properties.codarea)
        const o = st && origins.byUf.get(st.uf)
        return {
          type: 'Feature',
          geometry: f.geometry,
          properties: { code: f.properties.codarea, uf: st?.uf ?? '', name: st?.name ?? '', orders: o?.orders ?? 0, revenue: o?.revenueCents ?? 0, h: 0, r: 0 },
        }
      }),
    }
    c.maxState = Math.max(1, ...stateData.features.map((f) => Number(f.properties?.orders ?? 0)))
    for (const f of stateData.features) {
      const r = ratio(Number(f.properties?.orders ?? 0), c.maxState)
      f.properties = { ...f.properties, r, h: stateHeight(r) }
    }

    const map = new mapboxgl.Map({
      container: canvasRef.current,
      accessToken: session.token,
      style: 'mapbox://styles/mapbox/standard',
      projection: 'mercator',
      bounds: BRAZIL_BOUNDS,
      fitBoundsOptions: { padding: FIT },
      dragRotate: false,
      pitchWithRotate: true,
      maxPitch: MAX_PITCH,
      bearingSnap: 0,
      touchPitch: false,
      attributionControl: false,
      config: { basemap: basemapConfig(lookRef.current.appearance, lookRef.current.look, false) },
    })
    c.map = map
    c.popup = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 18, maxWidth: 'none', focusAfterOpen: false, className: 'omap-popup' })
    map.touchZoomRotate.disableRotation()
    map.keyboard.disableRotation()
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right')
    map.on('error', (e) => {
      const status = (e as unknown as { error?: { status?: number } }).error?.status
      if (status === 401 || status === 403) setError('O Mapbox recusou o token do mapa. Confira o token da API e as origens permitidas nele.')
    })

    const font = ['DIN Pro Medium', 'Arial Unicode MS Regular']
    map.on('load', () => {
      const top = { slot: 'top' } as const
      map.addSource('states', { type: 'geojson', data: stateData, promoteId: 'code' })
      map.addSource('mask', { type: 'geojson', data: maskAround(country.features) })
      map.addSource('cities', { type: 'geojson', data: EMPTY, promoteId: 'code' })
      map.addSource('selected', { type: 'geojson', data: EMPTY })

      const outline = (id: string, source: string, filter?: Expr) =>
        map.addLayer({ id, type: 'line', source, ...top, ...(filter ? { filter } : {}),
          paint: { 'line-emissive-strength': 1, 'line-color': '#555', 'line-width': 1, 'line-opacity': 0.55 } })
      // A altura e a intensidade do lilás acompanham o volume de pedidos.
      const extrusion = (id: string, source: string) =>
        map.addLayer({
          id, type: 'fill-extrusion', source, ...top, filter: ['>', ['get', 'orders'], 0],
          paint: {
            'fill-extrusion-height': 0,
            'fill-extrusion-base': 0,
            'fill-extrusion-opacity': 0,
            'fill-extrusion-color': ['case', HOVER, '#f9d9ff', ['interpolate', ['linear'], ['get', 'r'], 0, '#e4beff', 0.42, '#c58bfa', 1, '#9053ca']],
            'fill-extrusion-emissive-strength': 0.9,
            'fill-extrusion-vertical-gradient': true,
            'fill-extrusion-height-transition': { duration: 800, delay: 0 },
            'fill-extrusion-opacity-transition': { duration: 300, delay: 0 },
          },
        })
      const hoverFill = (id: string, source: string) =>
        map.addLayer({ id, type: 'fill', source, ...top, paint: { 'fill-emissive-strength': 1, 'fill-color': LILAC, 'fill-opacity': ['case', HOVER, 0.2, 0] } })

      hoverFill('states-fill', 'states')
      outline('states-line', 'states')
      extrusion('states-3d', 'states')
      map.addLayer({
        id: 'states-label', type: 'symbol', source: 'states', ...top,
        layout: {
          'text-field': ['case', ['>', ['get', 'orders'], 0], ['format', ['get', 'uf'], {}, '\n', {}, ['to-string', ['get', 'orders']], { 'font-scale': 0.82 }], ['get', 'uf']],
          'text-font': font, 'text-size': 13, 'symbol-sort-key': ['-', 0, ['get', 'orders']], 'symbol-z-elevate': true,
        },
        paint: { 'text-emissive-strength': 1, 'text-color': '#222', 'text-halo-color': '#fff', 'text-halo-width': 1.4 },
      })
      // Só o Brasil (ou, dentro de um estado, só aquele estado) fica visível: o resto some debaixo da máscara.
      map.addLayer({ id: 'mask', type: 'fill', source: 'mask', ...top, paint: { 'fill-emissive-strength': 1, 'fill-color': '#fff', 'fill-opacity': 1 } })
      hoverFill('cities-fill', 'cities')
      outline('cities-line', 'cities')
      map.addLayer({ id: 'cities-line-active', type: 'line', source: 'cities', ...top, filter: ['>', ['get', 'orders'], 0],
        paint: { 'line-emissive-strength': 1, 'line-color': LILAC, 'line-width': 1.6 } })
      extrusion('cities-3d', 'cities')
      map.addLayer({ id: 'selected-outline', type: 'line', source: 'selected', ...top, paint: { 'line-emissive-strength': 1, 'line-color': LILAC, 'line-width': 2.6 } })
      const cityLabel = {
        type: 'symbol' as const, source: 'cities', ...top,
        paint: { 'text-emissive-strength': 1, 'text-color': '#222', 'text-halo-color': '#fff', 'text-halo-width': 1.4 },
      }
      map.addLayer({
        ...cityLabel, id: 'cities-label', filter: ['>', ['get', 'orders'], 0],
        layout: {
          'text-field': ['format', ['get', 'name'], {}, '\n', {}, ['to-string', ['get', 'orders']], { 'font-scale': 0.82 }],
          'text-font': font, 'text-size': 12, 'symbol-sort-key': ['-', 0, ['get', 'orders']], 'symbol-z-elevate': true,
        },
      })
      map.addLayer({
        ...cityLabel, id: 'cities-label-minor', filter: ['==', ['get', 'orders'], 0], minzoom: 24,
        layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 11 },
      })

      // Passar o mouse: realça e mostra o resumo. Clicar num estado: abre o estado. Vale para o mapa plano e para o 3D.
      let hoveredSource: string | undefined
      let hoveredId: string | number | undefined
      const clearHover = () => {
        if (hoveredSource !== undefined && hoveredId !== undefined) map.setFeatureState({ source: hoveredSource, id: hoveredId }, { hover: false })
        hoveredSource = undefined
        hoveredId = undefined
        map.getCanvas().style.cursor = ''
        c.popup?.remove()
      }
      c.clearHover = clearHover
      const pick = (point: mapboxgl.PointLike) => {
        const ids = (c.selected ? ['cities-3d', 'cities-fill'] : ['states-3d', 'states-fill']).filter((id) => map.getLayer(id))
        return map.queryRenderedFeatures(point, { layers: ids })[0]
      }
      map.on('movestart', clearHover)
      map.on('mousemove', (e) => {
        if (map.isMoving() || e.originalEvent.buttons) return
        const f = pick(e.point)
        if (!f || f.id === undefined) return clearHover()
        if (hoveredId !== f.id || hoveredSource !== f.source) {
          if (hoveredSource !== undefined && hoveredId !== undefined) map.setFeatureState({ source: hoveredSource, id: hoveredId }, { hover: false })
          const source = f.source as string
          hoveredSource = source
          hoveredId = f.id
          map.setFeatureState({ source, id: f.id }, { hover: true })
          const prop = f.properties ?? {}
          const uf = c.selected ?? String(prop.uf)
          const total = c.selected ? origins.byUf.get(uf)?.orders ?? 0 : origins.total.orders
          const content = orderTip(String(prop.name), uf, Number(prop.orders), Number(prop.revenue), total, !!c.selected)
          map.getCanvas().style.cursor = 'pointer'
          c.popup?.setLngLat(e.lngLat).setDOMContent(content)
          if (!c.popup?.isOpen()) c.popup?.addTo(map)
        } else {
          c.popup?.setLngLat(e.lngLat)
        }
      })
      map.getCanvas().addEventListener('mouseleave', clearHover)
      map.on('click', (e) => {
        const f = pick(e.point)
        if (!f) return
        if (!c.selected) {
          const uf = f.properties?.uf as string | undefined
          if (uf) {
            clearHover()
            setSelectedUf(uf)
          }
          return
        }
        const found = c.cityFeatures.find((x) => x.properties.key === f.properties?.key)
        if (found) zoomToCity(c, found, origins)
      })

      c.loaded = true
      paint()
      fitLocked(BRAZIL_BOUNDS, 0)
      setReady(true)
    })

    // O mapa acompanha o tamanho da área (menu recolhido, tela cheia, janela redimensionada).
    const ro = new ResizeObserver(() => {
      map.resize()
      if (!c.selected && c.loaded) fitLocked(BRAZIL_BOUNDS, 0)
    })
    ro.observe(canvasRef.current)

    return () => {
      ro.disconnect()
      c.popup?.remove()
      map.remove()
      c.map = null
      c.loaded = false
      c.selected = null
      c.view3D = false
      c.clearHover = () => undefined
      c.baseLights = null
      setReady(false)
    }
  }, [boot, session, fitLocked, paint])

  // 5) Aparência: tema, iluminação (inclui "hora atual") e nomes do mapa-base.
  useEffect(() => {
    const map = ctx.current.map
    if (!ready || !map || !ctx.current.loaded) return
    const cfg = basemapConfig(appearance, look, !!selectedUf)
    for (const [k, v] of Object.entries(cfg)) map.setConfigProperty('basemap', k, v)
    applyLights(ctx.current, map, look)
    paint()
  }, [ready, appearance, look, selectedUf, paint])

  // Modelo 3D: os estados (ou as cidades, dentro de um estado) sobem conforme os pedidos.
  useEffect(() => {
    const c = ctx.current
    const map = c.map
    if (!ready || !map || !c.loaded) return
    c.view3D = view3D
    for (const id of ['states-3d', 'cities-3d']) {
      map.setPaintProperty(id, 'fill-extrusion-height', view3D ? ['get', 'h'] : 0)
      map.setPaintProperty(id, 'fill-extrusion-opacity', view3D ? 0.96 : 0)
    }
    if (view3D) {
      map.dragRotate.enable()
      map.touchZoomRotate.enableRotation()
      map.touchPitch.enable()
      map.keyboard.enableRotation()
      map.easeTo({ pitch: CAM_3D.pitch, bearing: CAM_3D.bearing, zoom: map.getZoom() + CAM_3D.closer, duration: 850 })
    } else {
      map.dragRotate.disable()
      map.touchZoomRotate.disableRotation()
      map.touchPitch.disable()
      map.keyboard.disableRotation()
      map.easeTo({ pitch: 0, bearing: 0, zoom: map.getZoom() - CAM_3D.closer, duration: 750 })
    }
  }, [ready, view3D])

  useEffect(() => {
    const map = ctx.current.map
    if (map && ready && view3D && !panMode) return enableOrbit(map)
  }, [ready, view3D, panMode])

  // 6) Selecionar um estado (ou voltar ao Brasil).
  useEffect(() => {
    const c = ctx.current
    const map = c.map
    if (!ready || !map || !boot || !c.loaded) return
    c.selected = selectedUf
    const national = selectedUf ? 'none' : 'visible'
    for (const id of ['states-fill', 'states-line', 'states-3d', 'states-label']) map.setLayoutProperty(id, 'visibility', national)
    c.clearHover()
    const src = (id: string) => map.getSource(id) as mapboxgl.GeoJSONSource
    let cancelled = false

    if (!selectedUf) {
      src('cities').setData(EMPTY)
      src('selected').setData(EMPTY)
      src('mask').setData(maskAround(boot.country.features))
      map.setLayerZoomRange('cities-label-minor', 24, 24)
      c.cityFeatures = []
      setCities({ status: 'idle', total: 0 })
      fitLocked(BRAZIL_BOUNDS, 800)
      return
    }

    const st = STATE_BY_UF.get(selectedUf)!
    const shape = boot.states.features.find((f) => f.properties.codarea === st.code)!
    const widthM = metersWide(boundsOf([shape]))
    src('mask').setData(maskAround([shape]))
    src('selected').setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: shape.geometry }] })
    src('cities').setData(EMPTY)
    setCities({ status: 'loading', total: 0 })
    fitLocked(boundsOf([shape]), 900, () => {
      if (!cancelled) map.setLayerZoomRange('cities-label-minor', map.getZoom() + 1.1, 24)
    })

    Promise.all([loadMunicipalities(st.code), loadMunicipalityNames(st.code)])
      .then(([mesh, names]) => {
        if (cancelled) return
        const byKey = new Map((boot.origins.byUf.get(selectedUf)?.cities ?? []).map((x) => [cityKey(x.name), x]))
        const maxOrders = Math.max(1, ...[...byKey.values()].map((x) => x.orders))
        const features = mesh.features.map((f) => {
          const name = names.get(f.properties.codarea) ?? f.properties.codarea
          const key = cityKey(name)
          const o = byKey.get(key)
          const r = ratio(o?.orders ?? 0, maxOrders)
          return {
            type: 'Feature' as const,
            geometry: f.geometry,
            properties: { code: f.properties.codarea, key, name, orders: o?.orders ?? 0, revenue: o?.revenueCents ?? 0, r, h: cityHeight(r, widthM) },
          }
        })
        c.cityFeatures = features
        c.maxCity = maxOrders
        src('cities').setData({ type: 'FeatureCollection', features })
        paint()
        setCities({ status: 'ok', total: features.length })
      })
      .catch(() => !cancelled && setCities({ status: 'error', total: 0 }))

    return () => {
      cancelled = true
    }
  }, [selectedUf, ready, boot, fitLocked, paint])

  // Esc volta para o Brasil.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (panelOpen) setPanelOpen(false)
      else setSelectedUf(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panelOpen])

  // Tela cheia do palco inteiro (mapa, botões, painel e legenda).
  useEffect(() => {
    const follow = () => setFullscreen(document.fullscreenElement === stageRef.current)
    document.addEventListener('fullscreenchange', follow)
    return () => document.removeEventListener('fullscreenchange', follow)
  }, [])

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void stageRef.current?.requestFullscreen().catch(() => setNotice('Este navegador não deixou expandir o mapa.'))
  }
  const toggle3D = () => {
    setPanMode(false)
    setView3D(v => !v)
  }
  const adjustCamera = (turn: number, tilt: number) => {
    const map = ctx.current.map
    if (!map) return
    map.easeTo({
      bearing: map.getBearing() + turn,
      pitch: Math.max(0, Math.min(MAX_PITCH, map.getPitch() + tilt)),
      duration: 360,
    })
  }
  const change = (patch: Partial<Appearance>) => {
    const next = { ...appearance, ...patch }
    setAppearance(next)
    saveAppearance(next)
  }

  const focusCity = (name: string) => {
    const c = ctx.current
    const f = c.cityFeatures.find((x) => x.properties.key === cityKey(name))
    if (f && boot) zoomToCity(c, f, boot.origins)
  }

  const view = useMemo(() => {
    if (!boot) return null
    const { origins } = boot
    if (!selectedUf) {
      const rows = [...origins.byUf.values()].filter((s) => s.orders > 0).sort((a, b) => b.orders - a.orders)
      return {
        title: 'Brasil',
        stat: origins.total,
        places: rows.length,
        placesLabel: rows.length === 1 ? 'estado com pedidos' : 'estados com pedidos',
        rows: rows.map((s) => ({ key: s.uf, name: STATE_BY_UF.get(s.uf)?.name ?? s.uf, tag: s.uf, orders: s.orders, revenueCents: s.revenueCents })),
      }
    }
    const s = origins.byUf.get(selectedUf)!
    return {
      title: STATE_BY_UF.get(selectedUf)!.name,
      stat: s,
      places: s.cities.length,
      placesLabel: s.cities.length === 1 ? 'cidade com pedidos' : 'cidades com pedidos',
      rows: s.cities.map((x) => ({ key: x.name, name: x.name, tag: '', orders: x.orders, revenueCents: x.revenueCents })),
    }
  }, [boot, selectedUf])

  const maxRow = Math.max(1, ...(view?.rows ?? []).map((r) => r.orders))
  const open = !!session
  const daily = usage?.daily
  const monthly = usage?.monthly
  const exhausted = !!usage && (usage.daily.openings >= usage.daily.limit || usage.monthly.openings >= usage.monthly.limit)
  const resetAt = usage && (usage.daily.openings >= usage.daily.limit ? usage.daily.resetsAt : usage.monthly.resetsAt)
  const canOpen = !!usage?.enabled && !exhausted && !opening && !!boot
  const usedPct = usage ? Math.min(100, 100 * Math.max(usage.daily.openings / Math.max(1, usage.daily.limit), usage.monthly.openings / Math.max(1, usage.monthly.limit))) : 0

  return (
    <div className="omap stack-lg">
      <div className="omap-head">
        <div>
          <h1>Mapa de pedidos</h1>
          <p className="muted">
            {view3D
              ? <><span className="omap-mouse-hint">{panMode ? 'Arraste para mover o mapa. Selecione Girar para mudar o ângulo.' : 'Arraste para os lados para girar ou para cima e para baixo para inclinar.'}</span>
                  <span className="omap-touch-hint">Gire com dois dedos ou deslize os dois juntos para inclinar.</span></>
              : 'De onde os clientes estão pedindo. Clique num estado para ver as cidades.'}
          </p>
        </div>
        {boot?.origins.source === 'demo' && <span className="omap-demo">Dados de exemplo</span>}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {notice && <Notice kind="warn">{notice}</Notice>}

      <div className="omap-layout">
        <section className="omap-card" aria-label="Mapa interativo">
          <div className="omap-stage" ref={stageRef} data-fullscreen={fullscreen || undefined} data-dark={mapDark || undefined}>
            <div className="omap-canvas" ref={canvasRef} />

            <div className="omap-controls">
              <button type="button" className="omap-icon" aria-label="Configurações do mapa" title="Configurações do mapa"
                aria-expanded={panelOpen} aria-controls="omap-settings" aria-pressed={panelOpen} onClick={() => setPanelOpen((v) => !v)}>
                <SlidersHorizontal size={19} aria-hidden="true" />
              </button>
              {open && (
                <button type="button" className="omap-icon" aria-label="Visualização 3D" title="Visualização 3D: os estados sobem conforme o número de pedidos"
                  aria-pressed={view3D} disabled={!ready} onClick={toggle3D}>
                  <Box size={18} aria-hidden="true" />
                </button>
              )}
              {open && document.fullscreenEnabled && (
                <button type="button" className="omap-icon" aria-label={fullscreen ? 'Sair da tela cheia' : 'Expandir mapa'}
                  title={fullscreen ? 'Sair da tela cheia' : 'Expandir mapa'} disabled={!ready} onClick={toggleFullscreen}>
                  {fullscreen ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}
                </button>
              )}
            </div>

            {panelOpen && (
              <section id="omap-settings" className="omap-settings" aria-label="Configurações do mapa">
                <header>
                  <h2>Configurações do mapa</h2>
                  <button type="button" className="omap-icon small" aria-label="Fechar configurações" onClick={() => setPanelOpen(false)}>
                    <X size={16} aria-hidden="true" />
                  </button>
                </header>
                <div className="omap-settings-body">
                  <label>
                    Iluminação
                    <select value={appearance.light} onChange={(e) => change({ light: e.target.value as LightChoice })}>
                      <option value="auto">Hora atual ({LIGHT_LABEL[lookFor('auto', clock, tick)]})</option>
                      <option value="day">Dia</option>
                      <option value="afternoon">Tarde</option>
                      <option value="dusk">Entardecer</option>
                      <option value="night">Noite</option>
                    </select>
                    {appearance.light === 'auto' && <small>Acompanha o horário da loja, como a maquete 3D.</small>}
                  </label>
                  <label>
                    Tema
                    <select value={appearance.theme} onChange={(e) => change({ theme: e.target.value as MapTheme })}>
                      <option value="default">Padrão</option>
                      <option value="faded">Suave</option>
                      <option value="monochrome">Monocromático</option>
                    </select>
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={appearance.labels} onChange={(e) => change({ labels: e.target.checked })} />
                    Nomes do mapa-base (mostra os países vizinhos)
                  </label>
                  <button type="button" className="btn" onClick={() => { setAppearance(DEFAULT_APPEARANCE); saveAppearance(DEFAULT_APPEARANCE) }}>
                    Restaurar aparência
                  </button>
                </div>
              </section>
            )}

            {open && (
              <div className="omap-crumbs">
                {selectedUf ? (
                  <button type="button" className="omap-crumb" onClick={() => setSelectedUf(null)} title="Voltar ao Brasil (Esc)">
                    <ArrowLeft size={15} aria-hidden="true" /> Brasil
                  </button>
                ) : (
                  <span className="omap-crumb current">Brasil</span>
                )}
                {selectedUf && (
                  <>
                    <span aria-hidden="true">›</span>
                    <span className="omap-crumb current">{view?.title}</span>
                  </>
                )}
              </div>
            )}
            {open && selectedUf && cities.status === 'loading' && <div className="omap-status">Carregando as cidades…</div>}
            {open && selectedUf && cities.status === 'error' && (
              <div className="omap-status error">
                Não consegui carregar as cidades.{' '}
                <button type="button" className="link" onClick={() => { const uf = selectedUf; setSelectedUf(null); setTimeout(() => setSelectedUf(uf), 0) }}>
                  Tentar de novo
                </button>
              </div>
            )}
            {open && ready && view3D && (
              <>
                <div className="omap-legend">
                  <i aria-hidden="true" /> Quanto mais alto, mais pedidos
                </div>
                <div className="omap-orbit" role="group" aria-label="Câmera 3D">
                  <div className="omap-drag-mode">
                    <button type="button" aria-pressed={!panMode} onClick={() => setPanMode(false)} title="Arraste para girar e inclinar"><Orbit/>Girar</button>
                    <button type="button" aria-pressed={panMode} onClick={() => setPanMode(true)} title="Arraste para deslocar o mapa"><Hand/>Mover</button>
                  </div>
                  <button type="button" aria-label="Girar para a esquerda" title="Girar para a esquerda" onClick={() => adjustCamera(-30,0)}><RotateCcw/></button>
                  <button type="button" aria-label="Girar para a direita" title="Girar para a direita" onClick={() => adjustCamera(30,0)}><RotateCw/></button>
                  <button type="button" aria-label="Aumentar inclinação" title="Aumentar inclinação" onClick={() => adjustCamera(0,10)}><ChevronUp/></button>
                  <button type="button" aria-label="Diminuir inclinação" title="Diminuir inclinação" onClick={() => adjustCamera(0,-10)}><ChevronDown/></button>
                  <button type="button" aria-label="Restaurar ângulo" title="Restaurar ângulo" onClick={() => ctx.current.map?.easeTo({bearing:CAM_3D.bearing, pitch:CAM_3D.pitch, duration:550})}><Scan/></button>
                </div>
              </>
            )}

            {open && !ready && (
              <div className="omap-placeholder" role="status">
                <LoaderCircle size={26} className="omap-spin" aria-hidden="true" />
                <p>Carregando o mapa…</p>
              </div>
            )}
            {!open && (
              <div className="omap-placeholder">
                {!boot && !error ? <Spinner label="Carregando o mapa do Brasil…" /> : (
                  <>
                    <MapPin size={30} strokeWidth={1.5} aria-hidden="true" />
                    <h2>Mapa de pedidos</h2>
                    <p>
                      {usageError
                        ? usageError
                        : !usage
                          ? 'Verificando a disponibilidade do mapa…'
                          : !usage.enabled
                            ? 'O mapa está desligado na API. Configure o token do Mapbox (MAPBOX_ACCESS_TOKEN) e reinicie a API.'
                            : exhausted
                              ? `O limite de aberturas foi atingido. Volta em ${fmtDate(resetAt!)}.`
                              : 'Abra o mapa para ver de onde vêm os pedidos. Cada abertura conta na cota do Mapbox.'}
                    </p>
                    <button type="button" className="btn btn-primary" onClick={openMap} disabled={!canOpen}>
                      {opening ? 'Abrindo…' : 'Abrir mapa'}
                    </button>
                    {(exhausted || usageError) && (
                      <button type="button" className="link" onClick={() => void refreshUsage()}>
                        Atualizar disponibilidade
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="omap-toolbar">
            <div className="omap-usage">
              <span>
                {daily && monthly
                  ? `Aberturas hoje: ${fmt.format(daily.openings)} de ${fmt.format(daily.limit)} · neste mês: ${fmt.format(monthly.openings)} de ${fmt.format(monthly.limit)}`
                  : 'Cota de aberturas'}
              </span>
              {usage && (
                <div className="omap-usage-bar" role="presentation">
                  <i style={{ width: `${usedPct}%` }} />
                </div>
              )}
            </div>
            {open && (
              <div className="omap-toolbar-actions">
                <button type="button" className="omap-icon small" aria-label="Reenquadrar o Brasil" title="Reenquadrar o Brasil"
                  onClick={() => (selectedUf ? setSelectedUf(null) : ctx.current.map && fitLocked(BRAZIL_BOUNDS, 600))}>
                  <LocateFixed size={17} />
                </button>
                <button type="button" className="omap-icon small" aria-label="Fechar mapa" title="Fechar mapa" onClick={() => closeMap()}>
                  <X size={17} />
                </button>
              </div>
            )}
          </div>
        </section>

        <aside className="omap-panel card">
          {view && (
            <>
              <header>
                <h2>{view.title}</h2>
              </header>
              <div className="omap-kpis">
                <div>
                  <span className="v">{view.stat.orders.toLocaleString('pt-BR')}</span>
                  <span className="l">pedidos</span>
                </div>
                <div>
                  <span className="v">{formatBRL(view.stat.revenueCents)}</span>
                  <span className="l">em vendas</span>
                </div>
                <div>
                  <span className="v">{view.places}</span>
                  <span className="l">{view.placesLabel}</span>
                </div>
              </div>

              <h3>{selectedUf ? 'Cidades' : 'Estados'} por pedidos</h3>
              {view.rows.length === 0 && <p className="muted">Nenhum pedido {selectedUf ? 'neste estado' : 'ainda'}.</p>}
              <ol className="omap-rows">
                {view.rows.map((r) => (
                  <li key={r.key}>
                    <button
                      type="button"
                      className="omap-row"
                      disabled={!open || !ready}
                      onClick={() => (selectedUf ? focusCity(r.name) : setSelectedUf(r.key))}
                      title={`${r.name}: ${r.orders} pedidos · ${formatBRL(r.revenueCents)}`}
                    >
                      <span className="omap-row-name">
                        {r.name}
                        {r.tag && <small>{r.tag}</small>}
                      </span>
                      <b>{r.orders.toLocaleString('pt-BR')}</b>
                      <span className="omap-bar" style={{ width: `${(r.orders / maxRow) * 100}%` }} />
                    </button>
                  </li>
                ))}
              </ol>
              {selectedUf && cities.status === 'ok' && (
                <p className="muted omap-note">{cities.total} municípios no mapa. Passe o mouse para ver os números de cada um.</p>
              )}
              {!open && <p className="muted omap-note">Abra o mapa para navegar pelos estados.</p>}
            </>
          )}
        </aside>
      </div>
    </div>
  )
}
