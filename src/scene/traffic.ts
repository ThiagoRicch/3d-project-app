import { STREET_CENTER_Z } from './layout'

// Tráfego das ruas: carros, motos e bicicletas numa simulação simples (sem Three.js, então é testável).
//
// Regras, iguais para todos:
//   1. cada veículo mantém distância do que vai à frente na própria faixa (nunca anda por dentro dele);
//   2. os cruzamentos têm semáforo de verdade: ruas no eixo X e ruas no eixo Z nunca têm verde ao mesmo
//      tempo, e há um "todos vermelhos" para limpar o cruzamento antes de liberar o outro lado;
//   3. as faixas laterais não se tocam: moto no corredor entre os carros, carro na faixa, bicicleta
//      na beirada junto ao meio-fio.
//
// Coordenada de percurso `u`: posição ao longo da rua, de −36 a +36 m, dando a volta (como antes).

export const LOOP = 72
export const ROAD_HALF = 2.75
/** Centro dos cruzamentos ao longo de cada rua. */
export const CROSSINGS = [-12, 12] as const
/** Distância do centro do cruzamento até onde a frente do veículo para (antes da faixa de pedestres). */
export const STOP_BEFORE = 4.9

export interface KindSpec {
  /** distância do eixo da rua até o centro do veículo, do lado do sentido de circulação */
  lane: number
  halfWidth: number
  len: number
  vmax: number
  accel: number
  /** folga mínima para o veículo da frente, parado */
  gap: number
}
export const CAR: KindSpec = { lane: 1.45, halfWidth: 0.75, len: 3.4, vmax: 4.6, accel: 2.2, gap: 1.6 }
export const MOTO: KindSpec = { lane: 0.36, halfWidth: 0.2, len: 2.0, vmax: 6.2, accel: 3.4, gap: 1.0 }
export const BIKE: KindSpec = { lane: 2.48, halfWidth: 0.2, len: 1.8, vmax: 2.4, accel: 1.0, gap: 0.8 }
export const KINDS = { car: CAR, moto: MOTO, bike: BIKE } as const
export type VehicleKind = keyof typeof KINDS

export const CAR_INNER_EDGE = CAR.lane - CAR.halfWidth
export const CAR_OUTER_EDGE = CAR.lane + CAR.halfWidth

// ---------------------------------------------------------------- semáforo

export const GREEN = 7
export const YELLOW = 1.4
export const ALL_RED = 3.2
const HALF_CYCLE = GREEN + YELLOW + ALL_RED
export const CYCLE = 2 * HALF_CYCLE

export type Light = 'green' | 'yellow' | 'red'

/** Cor do semáforo para as ruas no eixo X (`alongZ = false`) ou no eixo Z (`alongZ = true`). */
export function signalState(alongZ: boolean, t: number): Light {
  const p = (((t + (alongZ ? HALF_CYCLE : 0)) % CYCLE) + CYCLE) % CYCLE
  return p < GREEN ? 'green' : p < GREEN + YELLOW ? 'yellow' : 'red'
}

/** Quanto falta (s) para o amarelo acabar; só faz sentido quando o semáforo está amarelo. */
export function yellowLeft(alongZ: boolean, t: number): number {
  const p = (((t + (alongZ ? HALF_CYCLE : 0)) % CYCLE) + CYCLE) % CYCLE
  return Math.max(0, GREEN + YELLOW - p)
}

// ---------------------------------------------------------------- veículos

export interface Vehicle {
  id: string
  kind: VehicleKind
  axis: number
  alongZ: boolean
  dir: 1 | -1
  lane: number
  /** posição do centro ao longo da rua */
  u: number
  /** velocidade (m/s) e distância total andada (gira rodas e pedal) */
  v: number
  odo: number
  len: number
  halfWidth: number
  vmax: number
  accel: number
  gap: number
  paint: string
  shirt: string
  pants: string
  helmet: string
  /** moto com baú de entregas */
  delivery: boolean
  /** faixa de circulação: veículos da mesma chave seguem uns aos outros */
  key: string
}

export interface Pose {
  x: number
  z: number
  /** rotação em Y; a frente do modelo aponta para +X */
  heading: number
}

export function vehiclePose(v: Pick<Vehicle, 'axis' | 'alongZ' | 'dir' | 'lane' | 'u'>): Pose {
  // mão direita de quem segue o sentido
  const lane = v.axis + (v.alongZ ? -v.dir : v.dir) * v.lane
  return {
    x: v.alongZ ? lane : v.u,
    z: STREET_CENTER_Z + (v.alongZ ? v.u : lane),
    heading: (v.dir === 1 ? 0 : Math.PI) - (v.alongZ ? Math.PI / 2 : 0),
  }
}

const ring = (d: number) => ((d % LOOP) + LOOP) % LOOP
const B = 3.5 // frenagem confortável
const BRAKE = 7 // frenagem máxima

export class Traffic {
  time = 0
  vehicles: Vehicle[]

  constructor(vehicles: Vehicle[] = defaultFleet()) {
    this.vehicles = vehicles
  }

  step(dt: number) {
    let left = dt
    while (left > 1e-9) {
      const h = Math.min(left, 0.05)
      this.tick(h)
      left -= h
    }
  }

  private tick(dt: number) {
    const vs = this.vehicles
    const lights = [signalState(false, this.time), signalState(true, this.time)]
    const left = [yellowLeft(false, this.time), yellowLeft(true, this.time)]
    const moves: number[] = new Array(vs.length)
    for (let i = 0; i < vs.length; i++) {
      const me = vs[i]
      let target = me.vmax
      let room = Infinity

      // 1. veículo da frente, na mesma faixa
      let lead: Vehicle | null = null
      let leadGap = Infinity
      for (let j = 0; j < vs.length; j++) {
        const o = vs[j]
        if (j === i || o.key !== me.key) continue
        const ahead = ring((o.u - me.u) * me.dir)
        if (ahead < 1e-6) continue
        const gap = ahead - (me.len + o.len) / 2
        if (gap < leadGap) {
          leadGap = gap
          lead = o
        }
      }
      if (lead) {
        target = Math.min(target, Math.sqrt(lead.v * lead.v + 2 * B * Math.max(0, leadGap - me.gap)))
        room = Math.min(room, Math.max(0, leadGap - 0.2))
      }

      // 2. semáforo: para antes da faixa, a não ser que já seja tarde demais para frear
      const light = lights[me.alongZ ? 1 : 0]
      if (light !== 'green') {
        const front = me.u + (me.dir * me.len) / 2
        for (const c of CROSSINGS) {
          let ds = ring((c - me.dir * STOP_BEFORE - front) * me.dir)
          if (ds > LOOP - 0.05) ds = 0 // já está exatamente sobre a linha
          // No amarelo só segue quem chega à linha antes do vermelho (ou quem já não consegue frear nem no
          // máximo). No vermelho, só segue quem já não consegue parar. Todo o resto para antes da linha.
          const cannotStop = ds < (me.v * me.v) / (2 * BRAKE)
          const stop = light === 'red' ? !cannotStop : !(ds <= me.v * left[me.alongZ ? 1 : 0] - 0.3 || cannotStop)
          if (!stop) continue
          target = Math.min(target, Math.sqrt(2 * B * Math.max(0, ds - 0.1)))
          room = Math.min(room, ds)
        }
      }

      // 3. acelera ou freia até a velocidade-alvo, sem passar do espaço livre
      me.v = me.v < target ? Math.min(target, me.v + me.accel * dt) : Math.max(target, me.v - BRAKE * dt)
      const adv = Math.max(0, Math.min(me.v * dt, room))
      if (adv < me.v * dt) me.v = adv / dt
      moves[i] = adv
    }
    for (let i = 0; i < vs.length; i++) {
      const me = vs[i]
      me.u += me.dir * moves[i]
      if (me.u >= LOOP / 2) me.u -= LOOP
      else if (me.u < -LOOP / 2) me.u += LOOP
      me.odo += moves[i]
    }
    this.time += dt
  }
}

// ---------------------------------------------------------------- frota

const PAINT = ['#d36649', '#f1c25b', '#5a8eb4', '#d6e0e4', '#447276', '#975245']
const MOTO_PAINT = ['#d94f3d', '#2f6db3', '#f0b429', '#2a2f38', '#e8e4da', '#2f9e8f']
const SHIRT = ['#e39338', '#396cad', '#8da889', '#c65242', '#247578', '#e4d2b4', '#ab4566']
const PANTS = ['#37474f', '#455a64', '#5d4037', '#283593', '#4e342e']
const HELMET = ['#f2f2f2', '#d94f3d', '#2a2f38', '#f0b429', '#3b82c4']
const pick = <T>(list: readonly T[], i: number) => list[i % list.length]

/** Quatro ruas (as duas de cada eixo) × dois sentidos = 8 fluxos. */
const FLOWS = [-12, 12].flatMap((axis) =>
  [false, true].flatMap((alongZ) => ([1, -1] as const).map((dir) => ({ axis, alongZ, dir }))),
)
// Poucas motos e bicicletas (a maquete já é cheia): sempre uma à vista na rua da frente da loja (fluxos 4 e 5).
const MOTO_FLOWS = [4, 5, 1, 2, 7]
const BIKE_FLOWS = [5, 0, 3, 6]
const CARS_PER_FLOW = 2

const inCrossingZone = (u: number) => CROSSINGS.some((c) => Math.abs(u - c) < 9.5)

export function defaultFleet(): Vehicle[] {
  const out: Vehicle[] = []
  const add = (kind: VehicleKind, f: number, n: number, want: number) => {
    const flow = FLOWS[f]
    const spec = KINDS[kind]
    const key = [flow.axis, flow.alongZ, flow.dir, kind].join('/')
    // posição inicial livre: fora dos cruzamentos e longe dos outros da mesma faixa
    let u = want
    for (let k = 0; k < 120; k++) {
      const x = ((((want + k * 1.3 + LOOP / 2) % LOOP) + LOOP) % LOOP) - LOOP / 2
      const free =
        !inCrossingZone(x) &&
        out.every((o) => o.key !== key || Math.min(ring(o.u - x), ring(x - o.u)) > (o.len + spec.len) / 2 + 4)
      if (free) {
        u = x
        break
      }
    }
    const seed = f * 7 + n * 3 + (kind === 'moto' ? 1 : kind === 'bike' ? 2 : 0)
    out.push({
      id: `${kind}/${f}/${n}`,
      kind,
      axis: flow.axis,
      alongZ: flow.alongZ,
      dir: flow.dir,
      lane: spec.lane,
      u,
      v: 0,
      odo: 0,
      len: spec.len,
      halfWidth: spec.halfWidth,
      vmax: spec.vmax * (kind === 'car' ? 0.92 + ((seed * 37) % 17) / 100 : 1),
      accel: spec.accel,
      gap: spec.gap,
      paint: kind === 'car' ? pick(PAINT, seed) : pick(MOTO_PAINT, seed),
      shirt: pick(SHIRT, seed * 3),
      pants: pick(PANTS, seed * 2),
      helmet: pick(HELMET, seed),
      delivery: kind === 'moto' && seed % 3 === 0,
      key,
    })
  }
  FLOWS.forEach((_, f) => {
    for (let n = 0; n < CARS_PER_FLOW; n++) add('car', f, n, -36 + ((f * 13 + n * 36 + 5) % LOOP))
  })
  MOTO_FLOWS.forEach((f, n) => add('moto', f, n, -36 + ((f * 19 + 11) % LOOP)))
  BIKE_FLOWS.forEach((f, n) => add('bike', f, n, -36 + ((f * 23 + 29) % LOOP)))
  return out
}

/** A simulação que a maquete usa (avançada uma vez por quadro). */
export const traffic = new Traffic()

/**
 * Perna de duas articulações (coxa + canela) no plano XY: dado o quadril e o pé, devolve o giro de cada junta
 * em torno de Z. O joelho sempre dobra para a frente (+X). A coxa e a canela apontam para −Y em repouso.
 */
export function solveLeg(hip: readonly [number, number], foot: readonly [number, number], l1: number, l2: number) {
  const dx = foot[0] - hip[0]
  const dy = foot[1] - hip[1]
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 1e-4)
  const cos = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
  const thigh = Math.atan2(dy, dx) + Math.acos(cos)
  const kneeX = hip[0] + l1 * Math.cos(thigh)
  const kneeY = hip[1] + l1 * Math.sin(thigh)
  const shin = Math.atan2(foot[1] - kneeY, foot[0] - kneeX)
  return {
    /** rotação Z do grupo da coxa */
    thigh: thigh + Math.PI / 2,
    /** rotação Z do grupo da canela, relativa à coxa */
    shin: shin - thigh,
    /** onde o joelho fica (útil para testes) */
    knee: [kneeX, kneeY] as const,
  }
}
