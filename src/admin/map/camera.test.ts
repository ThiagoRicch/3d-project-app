import { describe, expect, it } from 'vitest'
import { MAX_PITCH, orbit } from './camera'

describe('Câmera 3D do mapa', () => {
  it('gira a partir da orientação escolhida sem alterar a inclinação', () => {
    expect(orbit(-18, 52, 100, 0)).toEqual({ bearing: 27, pitch: 52 })
    expect(orbit(175, 40, 100, 0).bearing).toBeGreaterThan(180)
  })

  it('inclina para os dois lados sem passar dos limites da câmera', () => {
    expect(orbit(14, 52, 0, 100)).toEqual({ bearing: 14, pitch: 20 })
    expect(orbit(14, 52, 0, -500).pitch).toBe(MAX_PITCH)
    expect(orbit(14, 52, 0, 500).pitch).toBe(0)
  })
})
