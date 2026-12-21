import { describe, expect, it } from 'vitest'
import { STREET_CENTER_Z } from './layout'
import {
  ALL_RED,
  BIKE,
  CAR_INNER_EDGE,
  CAR_OUTER_EDGE,
  CROSSINGS,
  CYCLE,
  MOTO,
  ROAD_HALF,
  STOP_BEFORE,
  Traffic,
  defaultFleet,
  signalState,
  solveLeg,
  vehiclePose,
  type Vehicle,
} from './traffic'

/** Retângulo do veículo no chão (alinhado aos eixos: eles só andam em X ou em Z). */
function box(v: Vehicle) {
  const p = vehiclePose(v)
  const hx = v.alongZ ? v.halfWidth : v.len / 2
  const hz = v.alongZ ? v.len / 2 : v.halfWidth
  return { x0: p.x - hx, x1: p.x + hx, z0: p.z - hz, z1: p.z + hz }
}
const overlap = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1

describe('faixas das motos, carros e bicicletas', () => {
  it('moto no corredor, carro na faixa e bicicleta na beirada, com folga entre eles', () => {
    expect(MOTO.lane - MOTO.halfWidth).toBeGreaterThan(0.1) // folga para a moto que vem no sentido oposto (≥ 0,2 m)
    expect(CAR_INNER_EDGE - (MOTO.lane + MOTO.halfWidth)).toBeGreaterThanOrEqual(0.12)
    expect(BIKE.lane - BIKE.halfWidth - CAR_OUTER_EDGE).toBeGreaterThanOrEqual(0.05)
    expect(BIKE.lane + BIKE.halfWidth).toBeLessThanOrEqual(ROAD_HALF)
  })

  it('quantidades enxutas: 16 carros, 5 motos e 4 bicicletas, com ids únicos', () => {
    const fleet = defaultFleet()
    expect(fleet.filter((v) => v.kind === 'car')).toHaveLength(16)
    expect(fleet.filter((v) => v.kind === 'moto')).toHaveLength(5)
    expect(fleet.filter((v) => v.kind === 'bike')).toHaveLength(4)
    expect(new Set(fleet.map((v) => v.id)).size).toBe(fleet.length)
  })

  it('segue a mão direita e o heading aponta para onde anda', () => {
    for (const v of defaultFleet()) {
      const a = vehiclePose(v)
      const b = vehiclePose({ ...v, u: v.u + v.dir * 0.1 })
      const dx = b.x - a.x
      const dz = b.z - a.z
      // frente do modelo = +X girado pelo heading (rotação em Y: (cos h, 0, −sen h))
      expect(dx * Math.cos(a.heading) - dz * Math.sin(a.heading)).toBeGreaterThan(0)
      const across = v.alongZ ? a.x - v.axis : a.z - STREET_CENTER_Z - v.axis
      expect(Math.abs(across)).toBeCloseTo(v.lane, 5)
      expect(Math.sign(across)).toBe(v.alongZ ? -v.dir : v.dir)
    }
  })
})

describe('semáforo', () => {
  it('nunca há verde (nem amarelo) nos dois sentidos ao mesmo tempo e existe um "todos vermelhos"', () => {
    let allRed = 0
    for (let t = 0; t < CYCLE * 2; t += 0.05) {
      const x = signalState(false, t)
      const z = signalState(true, t)
      expect(x !== 'red' && z !== 'red').toBe(false)
      if (x === 'red' && z === 'red') allRed += 0.05
    }
    expect(allRed / 4).toBeGreaterThanOrEqual(ALL_RED - 0.1)
  })
})

describe('simulação do tráfego', () => {
  it('em 20 minutos simulados nenhum veículo encosta em outro (mesma faixa, faixas vizinhas ou cruzamento)', () => {
    const traffic = new Traffic()
    const n = traffic.vehicles.length
    let worst = ''
    for (let t = 0; t < 1200; t += 0.05) {
      traffic.step(0.05)
      const boxes = traffic.vehicles.map(box)
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++)
          if (!worst && overlap(boxes[i], boxes[j]))
            worst = `${traffic.vehicles[i].id} × ${traffic.vehicles[j].id} em t=${t.toFixed(1)}s`
    }
    expect(worst).toBe('')
  })

  it('ninguém fura o sinal: a frente só passa da linha de parada no verde, no amarelo ou até 0,5 s depois do vermelho', () => {
    const traffic = new Traffic()
    const stopped = new Set<string>()
    const prev = new Map<string, number>()
    let crossings = 0
    let atRed = 0
    for (let t = 0; t < 1800; t += 0.05) {
      traffic.step(0.05)
      for (const v of traffic.vehicles) {
        if (v.v < 0.05) stopped.add(v.id)
        const front = v.u + (v.dir * v.len) / 2
        for (const c of CROSSINGS) {
          const s = (front - (c - v.dir * STOP_BEFORE)) * v.dir // > 0: a frente já passou da linha
          const key = v.id + '/' + c
          const before = prev.get(key)
          prev.set(key, s)
          if (before === undefined || Math.abs(s - before) > 1) continue // volta ao início do percurso
          if (before <= 1e-6 && s > 1e-6) {
            crossings++
            if (signalState(v.alongZ, traffic.time) === 'red' && redAge(v.alongZ, traffic.time) > 0.5) atRed++
          }
        }
      }
    }
    expect(crossings).toBeGreaterThan(200) // o teste de fato viu muita gente passar
    expect(atRed).toBe(0)
    expect(stopped.size).toBeGreaterThan(5) // e muita gente parando nos semáforos
    for (const v of traffic.vehicles) expect(v.odo, v.id).toBeGreaterThan(150) // ninguém ficou preso
  })
})

function redAge(alongZ: boolean, t: number) {
  // segundos desde que o vermelho começou para esse eixo
  let s = 0
  while (signalState(alongZ, t - s) === 'red' && s < CYCLE) s += 0.1
  return s
}

describe('perna do ciclista', () => {
  const L = 0.42

  function foot(hip: [number, number], leg: ReturnType<typeof solveLeg>) {
    // coxa/canela apontam para −Y e giram em Z: o vetor (0,−1) vira (sen r, −cos r)
    const k: [number, number] = [hip[0] + L * Math.sin(leg.thigh), hip[1] - L * Math.cos(leg.thigh)]
    const total = leg.thigh + leg.shin
    return [k[0] + L * Math.sin(total), k[1] - L * Math.cos(total)] as const
  }

  it('o pé chega ao pedal ao longo de toda a pedalada e o joelho fica à frente', () => {
    const hip: [number, number] = [-0.18, 0.93]
    for (let a = 0; a < Math.PI * 2; a += 0.2) {
      const pedal: [number, number] = [0.17 * Math.cos(a), 0.32 + 0.17 * Math.sin(a) + 0.08]
      const leg = solveLeg(hip, pedal, L, L)
      const f = foot(hip, leg)
      expect(f[0]).toBeCloseTo(pedal[0], 3)
      expect(f[1]).toBeCloseTo(pedal[1], 3)
      expect(leg.knee[0]).toBeGreaterThan(hip[0])
    }
  })

  it('não estica além do tamanho da perna', () => {
    const leg = solveLeg([0, 1], [0, -5], L, L)
    expect(Number.isFinite(leg.thigh + leg.shin)).toBe(true)
  })
})

