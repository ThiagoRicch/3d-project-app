import { parseHHMM, phaseName } from '../../scene/dayNight'

/** Iluminação escolhida no painel do mapa. "auto" segue a hora real da loja, como a maquete 3D. */
export type LightChoice = 'auto' | 'day' | 'afternoon' | 'dusk' | 'night'
/** O que o Mapbox Standard sabe desenhar. "afternoon" usa o preset "day" com luz mais quente (ver `afternoonLights`). */
export type Look = 'dawn' | 'day' | 'afternoon' | 'dusk' | 'night'
export type MapTheme = 'default' | 'faded' | 'monochrome'

export interface Appearance {
  theme: MapTheme
  light: LightChoice
  /** Nomes do mapa-base. Ficam acima da máscara, então aparecem também os países vizinhos: por isso começa desligado. */
  labels: boolean
}

export const DEFAULT_APPEARANCE: Appearance = { theme: 'default', light: 'auto', labels: false }

export const LIGHT_LABEL: Record<Exclude<Look, 'dawn'> | 'dawn', string> = {
  dawn: 'Amanhecer',
  day: 'Dia',
  afternoon: 'Tarde',
  dusk: 'Entardecer',
  night: 'Noite',
}

const KEY = 'orders-map-appearance'
const LIGHTS: LightChoice[] = ['auto', 'day', 'afternoon', 'dusk', 'night']
const THEMES: MapTheme[] = ['default', 'faded', 'monochrome']

export function loadAppearance(): Appearance {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Appearance> | null
    return {
      theme: THEMES.includes(saved?.theme as MapTheme) ? (saved!.theme as MapTheme) : DEFAULT_APPEARANCE.theme,
      light: LIGHTS.includes(saved?.light as LightChoice) ? (saved!.light as LightChoice) : DEFAULT_APPEARANCE.light,
      labels: typeof saved?.labels === 'boolean' ? saved.labels : DEFAULT_APPEARANCE.labels,
    }
  } catch {
    return DEFAULT_APPEARANCE
  }
}

export function saveAppearance(a: Appearance) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a))
  } catch {
    // sem armazenamento (aba anônima): as opções continuam funcionando, só não ficam salvas
  }
}

/** Hora (0–24, fracionada) no fuso informado. */
export function hourIn(timeZone: string, ms: number): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(ms)
  const num = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0)
  return num('hour') + num('minute') / 60
}

export interface SkyClock {
  timeZone: string
  /** diferença entre o relógio da API e o do navegador */
  offsetMs: number
  sunrise: number
  sunset: number
}

export const DEFAULT_CLOCK: SkyClock = { timeZone: 'America/Sao_Paulo', offsetMs: 0, sunrise: 5.5, sunset: 18.5 }

export function clockFromEnvironment(e: { now: string; timezone?: string; sunrise?: string; sunset?: string }): SkyClock {
  return {
    timeZone: e.timezone || DEFAULT_CLOCK.timeZone,
    offsetMs: new Date(e.now).getTime() - Date.now(),
    sunrise: parseHHMM(e.sunrise, DEFAULT_CLOCK.sunrise),
    sunset: parseHHMM(e.sunset, DEFAULT_CLOCK.sunset),
  }
}

/** Mesmas fases da maquete 3D (madrugada, amanhecer, manhã, tarde, entardecer, noite) traduzidas para o Mapbox. */
export function currentLook(clock: SkyClock, nowMs: number): Look {
  const hour = hourIn(clock.timeZone, nowMs + clock.offsetMs)
  switch (phaseName(hour, clock.sunrise, clock.sunset)) {
    case 'Amanhecer':
      return 'dawn'
    case 'Manhã':
      return 'day'
    case 'Tarde':
      return 'afternoon'
    case 'Entardecer':
      return 'dusk'
    default:
      return 'night'
  }
}

export function lookFor(choice: LightChoice, clock: SkyClock, nowMs: number): Look {
  return choice === 'auto' ? currentLook(clock, nowMs) : choice
}

/** Mapa escuro = texto claro por cima. */
export const isDarkLook = (look: Look) => look === 'night' || look === 'dusk'

/** Presets do Mapbox Standard (o "tarde" é o preset "day" com sol baixo e quente, aplicado em `applyLook`). */
export const PRESET: Record<Look, 'dawn' | 'day' | 'dusk' | 'night'> = {
  dawn: 'dawn',
  day: 'day',
  afternoon: 'day',
  dusk: 'dusk',
  night: 'night',
}
