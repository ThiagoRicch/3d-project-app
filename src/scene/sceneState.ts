import { useSyncExternalStore } from 'react'

// Estado compartilhado entre a cena 3D (que lê a cada frame) e os painéis HTML (que reagem a mudanças).
// "clock" é mutável de propósito: muda 60x por segundo quando a hora está "tocando" e não deve re-renderizar o React.

export type RainMode = 'auto' | 'on' | 'off'

export type View = 'Loja' | 'Fachada' | 'Bairro' | 'Balcão'

export interface SceneSettings {
  view: View
  cameraRevision: number
  clockMode: 'real' | 'manual'
  playing: boolean
  minutesPerSecond: number
  rainMode: RainMode
  apiRaining: boolean
  /** 0..1: garoa ~0,5 · chuva ~0,75 · tempestade 1 */
  apiRainLevel: number
  sunrise: number
  sunset: number
  openHour: number
  closeHour: number
  /** diferença entre o relógio do servidor e o do navegador */
  offsetMs: number
  decorativeVisitors: boolean
  storeName: string
  weatherLocation: string
  weatherCode: number
  weatherLabel: string
  temperatureC: number | null
  weatherSource: string
}

export const clock = { manualHour: 12 }

let state: SceneSettings = {
  view: 'Loja',
  cameraRevision: 0,
  clockMode: 'real',
  playing: false,
  minutesPerSecond: 20,
  rainMode: 'auto',
  apiRaining: false,
  apiRainLevel: 0,
  sunrise: 5.5,
  sunset: 18.5,
  openHour: 8,
  closeHour: 20,
  offsetMs: 0,
  decorativeVisitors: true,
  storeName: 'Papelaria',
  weatherLocation: '',
  weatherCode: -1,
  weatherLabel: '—',
  temperatureC: null,
  weatherSource: '',
}
const listeners = new Set<() => void>()

export const sceneStore = {
  get: () => state,
  set(patch: Partial<SceneSettings>) {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
}

export function useSceneSettings(): SceneSettings {
  return useSyncExternalStore(sceneStore.subscribe, sceneStore.get)
}

const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })

/** Hora de São Paulo (fracionada) de um instante, não importa o fuso do computador. */
export function saoPauloHour(ms: number): number {
  const parts = fmt.formatToParts(new Date(ms))
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0)
  return (get('hour') % 24) + get('minute') / 60 + get('second') / 3600
}

/** Hora que a cena deve mostrar agora (real ou a que o usuário escolheu no painel de teste). */
export function currentHour(): number {
  const s = state
  return s.clockMode === 'manual' ? clock.manualHour : saoPauloHour(Date.now() + s.offsetMs)
}

export function isRainingNow(): boolean {
  const s = state
  return s.rainMode === 'on' ? true : s.rainMode === 'off' ? false : s.apiRaining
}

/** Intensidade da chuva na cena (0 a 1), respeitando o modo escolhido no painel de teste. */
export function rainLevelNow(): number {
  const s = state
  return s.rainMode === 'on' ? 1 : s.rainMode === 'off' ? 0 : s.apiRainLevel
}

export function isStoreOpenNow(): boolean {
  const h = currentHour()
  return h >= state.openHour && h < state.closeHour
}

/**
 * Quanto as luzes de DENTRO da loja estão acesas (0 = apagadas, 1 = acesas). Cai suavemente a zero quando a loja
 * fecha e sobe quando ela abre. É mutável de propósito: lido a cada frame por várias luzes, sem re-renderizar o React.
 */
export const interiorLight = { level: 1, ready: false }

/** Aproxima `interiorLight.level` de aberta/fechada (fade de ~1 s). Chamado uma vez por frame pela cena. */
export function updateInteriorLight(dtSeconds: number, open = isStoreOpenNow()) {
  const target = open ? 1 : 0
  if (!interiorLight.ready) {
    interiorLight.ready = true // se a página abriu com a loja fechada, já nasce apagada
    interiorLight.level = target
    return
  }
  interiorLight.level += (target - interiorLight.level) * (1 - Math.exp(-3.5 * dtSeconds))
  if (Math.abs(target - interiorLight.level) < 0.002) interiorLight.level = target
}

/** Avança o relógio manual quando "tocando". Chamado a cada frame pela cena. */
export function advanceClock(dtSeconds: number) {
  if (state.clockMode === 'manual' && state.playing) {
    clock.manualHour = (clock.manualHour + (dtSeconds * state.minutesPerSecond) / 60) % 24
  }
}
