// Cálculo do céu e da luz a partir da HORA (0–24, fracionada), nascer/pôr do sol e chuva.
// Funções puras (sem Three.js) para serem fáceis de testar.

export type RGB = [number, number, number]

export interface Sky {
  /** 0 = noite fechada, 1 = dia pleno */
  daylight: number
  sunDir: [number, number, number]
  sunIntensity: number
  sunColor: RGB
  moonIntensity: number
  ambientIntensity: number
  ambientColor: RGB
  skyColor: RGB
  /** 0..1: quanto os postes/luzes da loja devem estar acesos */
  lamps: number
  /** 0..1: intensidade do neon */
  neon: number
  bloom: number
  rain: number
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

const NIGHT_SKY: RGB = [0.035, 0.025, 0.11]
const DAY_SKY: RGB = [0.47, 0.74, 1.0]
const DUSK_SKY: RGB = [0.95, 0.5, 0.45]
const RAIN_SKY: RGB = [0.4, 0.43, 0.49]

/**
 * @param hour    hora do dia no fuso de São Paulo, ex.: 14.5 = 14h30
 * @param sunrise nascer do sol em horas (ex.: 5.27)
 * @param sunset  pôr do sol em horas (ex.: 18.85)
 * @param rain    0 (sem chuva) a 1 (chuva forte)
 */
export function computeSky(hour: number, sunrise: number, sunset: number, rain: number): Sky {
  const h = ((hour % 24) + 24) % 24
  const rise = smooth(sunrise - 0.6, sunrise + 0.8, h)
  const set = 1 - smooth(sunset - 0.8, sunset + 0.6, h)
  const daylight = clamp(rise * set)
  const phase = clamp((h - sunrise) / Math.max(0.1, sunset - sunrise))
  const elevation = Math.sin(Math.PI * phase) // 0 no horizonte, 1 ao meio-dia
  // o sol anda de um lado ao outro; fica sempre um pouco à frente da câmera para as sombras aparecerem
  const sunDir: [number, number, number] = [lerp(-1, 1, phase) * 0.9, 0.3 + 0.9 * elevation, 0.55]
  const twilight = clamp(daylight * (1 - daylight) * 4)

  let sky = mix(NIGHT_SKY, DAY_SKY, daylight)
  sky = mix(sky, DUSK_SKY, twilight * 0.55)
  const overcast = rain * (0.35 + 0.65 * daylight)
  sky = mix(sky, mix(RAIN_SKY, NIGHT_SKY, 1 - daylight), overcast * 0.8)

  const sunColor = mix([1.0, 0.95, 0.85], [1.0, 0.6, 0.35], twilight)
  const lamps = clamp(1 - smooth(0.2, 0.72, daylight) + rain * daylight * 0.45)
  return {
    daylight,
    sunDir,
    sunIntensity: daylight * (2.6 - 1.6 * rain),
    sunColor,
    moonIntensity: (1 - daylight) * 0.55,
    ambientIntensity: lerp(0.42, 0.85, daylight) * (1 - 0.18 * rain),
    ambientColor: mix([0.45, 0.38, 0.85], [1, 1, 1], daylight),
    skyColor: sky,
    lamps,
    neon: clamp(0.22 + 0.78 * (1 - daylight)),
    bloom: lerp(1.15, 0.3, daylight),
    rain,
  }
}

/** "05:16" -> 5.2667 */
export function parseHHMM(s: string | undefined, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(s ?? '')
  return m ? Number(m[1]) + Number(m[2]) / 60 : fallback
}

export function formatHour(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24)
  const m = Math.floor((hour - Math.floor(hour)) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function phaseName(hour: number, sunrise: number, sunset: number): string {
  if (hour < sunrise - 0.5) return 'Madrugada'
  if (hour < sunrise + 1.5) return 'Amanhecer'
  if (hour < 12) return 'Manhã'
  if (hour < sunset - 1.5) return 'Tarde'
  if (hour < sunset + 0.7) return 'Entardecer'
  return 'Noite'
}
