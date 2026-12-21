import { describe, expect, it } from 'vitest'
import { clock, interiorLight, isStoreOpenNow, sceneStore, updateInteriorLight } from './sceneState'

describe('luzes de dentro da loja', () => {
  it('apagam por completo quando a loja fecha e acendem de novo quando abre', () => {
    sceneStore.set({ clockMode: 'manual', openHour: 8, closeHour: 20 })
    clock.manualHour = 15
    expect(isStoreOpenNow()).toBe(true)
    updateInteriorLight(0.016) // primeiro quadro: já nasce no estado certo
    expect(interiorLight.level).toBe(1)

    clock.manualHour = 21.5 // fecha
    expect(isStoreOpenNow()).toBe(false)
    updateInteriorLight(0.016)
    expect(interiorLight.level).toBeLessThan(1) // começa a apagar, sem estalo
    expect(interiorLight.level).toBeGreaterThan(0.9)
    for (let i = 0; i < 300; i++) updateInteriorLight(0.016) // ~5 s
    expect(interiorLight.level).toBe(0)

    clock.manualHour = 9 // abre
    for (let i = 0; i < 300; i++) updateInteriorLight(0.016)
    expect(interiorLight.level).toBe(1)
  })
})
