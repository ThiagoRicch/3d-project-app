import { describe, expect, it } from 'vitest'
import { computeSky, formatHour, parseHHMM, phaseName } from './dayNight'

const SUNRISE = 5.27
const SUNSET = 18.85

describe('computeSky', () => {
  it('é noite de madrugada: sem sol, postes e neon acesos', () => {
    const s = computeSky(2, SUNRISE, SUNSET, 0)
    expect(s.daylight).toBeLessThan(0.01)
    expect(s.sunIntensity).toBeLessThan(0.05)
    expect(s.lamps).toBeGreaterThan(0.95)
    expect(s.neon).toBeGreaterThan(0.95)
  })
  it('ao meio-dia há sol forte e luzes apagadas', () => {
    const s = computeSky(12, SUNRISE, SUNSET, 0)
    expect(s.daylight).toBeGreaterThan(0.99)
    expect(s.sunIntensity).toBeGreaterThan(2)
    expect(s.lamps).toBeLessThan(0.05)
  })
  it('no entardecer a luz fica entre dia e noite', () => {
    const s = computeSky(SUNSET, SUNRISE, SUNSET, 0)
    expect(s.daylight).toBeGreaterThan(0.1)
    expect(s.daylight).toBeLessThan(0.9)
    expect(s.lamps).toBeGreaterThan(0.1)
  })
  it('chuva escurece o dia e liga as luzes mais cedo', () => {
    const dry = computeSky(12, SUNRISE, SUNSET, 0)
    const wet = computeSky(12, SUNRISE, SUNSET, 1)
    expect(wet.sunIntensity).toBeLessThan(dry.sunIntensity)
    expect(wet.lamps).toBeGreaterThan(dry.lamps)
    expect(wet.skyColor[0]).toBeLessThan(dry.skyColor[0])
  })
})

describe('helpers', () => {
  it('converte e formata horas', () => {
    expect(parseHHMM('05:16', 0)).toBeCloseTo(5.267, 2)
    expect(parseHHMM(undefined, 6)).toBe(6)
    expect(formatHour(14.5)).toBe('14:30')
    expect(formatHour(24.25)).toBe('00:15')
  })
  it('nomeia o período do dia', () => {
    expect(phaseName(2, SUNRISE, SUNSET)).toBe('Madrugada')
    expect(phaseName(10, SUNRISE, SUNSET)).toBe('Manhã')
    expect(phaseName(15, SUNRISE, SUNSET)).toBe('Tarde')
    expect(phaseName(22, SUNRISE, SUNSET)).toBe('Noite')
  })
})
