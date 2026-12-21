import { describe, expect, it } from 'vitest'
import { STREET_CENTER_Z } from './layout'
import { MASTS, INTERSECTIONS, POLE_OFFSET, nearestLampDistance } from './signals'
import { CAR, STOP_BEFORE, vehiclePose } from './traffic'

describe('semáforos de braço', () => {
  it('só 2 mastros por cruzamento (8 no total) e cada um serve duas vias', () => {
    expect(INTERSECTIONS).toHaveLength(4)
    expect(MASTS).toHaveLength(8)
    for (const m of MASTS) expect(m.heads).toHaveLength(2)
  })

  it('cada um dos 4 sentidos de cada cruzamento tem exatamente uma cabeça', () => {
    for (const [ox, oz] of INTERSECTIONS) {
      const heads = MASTS.filter((m) => Math.hypot(m.x - ox, m.z - oz) < 6).flatMap((m) => m.heads)
      const keys = heads.map((h) => `${h.alongZ ? 'Z' : 'X'}${h.dir}`).sort()
      expect(keys).toEqual(['X-1', 'X1', 'Z-1', 'Z1'])
    }
  })

  it('o mastro fica na calçada, e a cabeça fica sobre o centro da faixa dos carros', () => {
    for (const m of MASTS) {
      const [ox, oz] = INTERSECTIONS.find(([x, z]) => Math.hypot(m.x - x, m.z - z) < 5)!
      // fora do asfalto (meia-pista 2,75 m) nos dois eixos
      expect(Math.abs(m.x - ox)).toBeCloseTo(POLE_OFFSET, 5)
      expect(Math.abs(m.z - oz)).toBeCloseTo(POLE_OFFSET, 5)
      for (const h of m.heads) {
        const probe = { axis: h.alongZ ? ox : oz - STREET_CENTER_Z, alongZ: h.alongZ, dir: h.dir, lane: CAR.lane, u: 0 }
        const lane = vehiclePose(probe)
        // a cabeça está a 1,45 m do eixo, do lado certo (mão direita de quem chega)
        if (h.alongZ) expect(h.x).toBeCloseTo(lane.x, 5)
        else expect(h.z).toBeCloseTo(lane.z, 5)
        // lentes viradas contra quem chega
        const travel = h.alongZ ? [0, h.dir] : [h.dir, 0]
        expect(h.faceX * travel[0] + h.faceZ * travel[1]).toBe(-1)
      }
    }
  })

  it('a cabeça fica depois da linha de parada, e não colada a ela', () => {
    for (const m of MASTS) {
      const [ox, oz] = INTERSECTIONS.find(([x, z]) => Math.hypot(m.x - x, m.z - z) < 5)!
      for (const h of m.heads) {
        // distância da cabeça até o centro do cruzamento, ao longo da rua
        const along = h.alongZ ? Math.abs(h.z - oz) : Math.abs(h.x - ox)
        expect(along).toBeLessThan(STOP_BEFORE)
      }
    }
  })

  it('nenhum mastro fica ao lado de um poste de luz (nada redundante)', () => {
    for (const m of MASTS) expect(nearestLampDistance(m)).toBeGreaterThan(4)
  })
})
