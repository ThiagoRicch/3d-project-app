import { afterEach, expect, it, vi } from 'vitest'
import { localForecast } from './localForecast'
import type { Environment } from '../api/types'

const legacy = { storeName: 'Aurora', raining: true, description: 'garoa', temperatureC: 27 } as Environment
afterEach(() => vi.unstubAllGlobals())

it.each([
  [0.05, 51, 900, false, 'predomínio de sol'],
  [0.13, 53, 0, false, 'parcialmente nublado'],
  [0.2, 53, 0, true, 'garoa'],
  [1.5, 95, 0, true, 'tempestade'],
] as const)(
  'interpreta %s mm e o código %s',
  async (precipitation, weather_code, sunshine_duration, raining, description) => {
    const request = vi
      .fn()
      .mockResolvedValue(
        Response.json({
          current: { precipitation, weather_code, sunshine_duration, temperature_2m: 25.7, cloud_cover: 59 },
          daily: { sunrise: ['2026-12-20T05:17'], sunset: ['2026-12-20T18:52'] },
        }),
      )
    vi.stubGlobal('fetch', request)
    expect(await localForecast(legacy)).toMatchObject({
      location: 'Parque Taipas',
      storeName: 'Aurora',
      raining,
      description,
      temperatureC: 25.7,
      sunrise: '05:17',
    })
    expect(request).toHaveBeenCalledWith(
      expect.stringContaining('latitude=-23.4288&longitude=-46.7138'),
      expect.objectContaining({ credentials: 'omit' }),
    )
  },
)

it('não exibe o clima antigo se a consulta falhar', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error()))
  expect(await localForecast(legacy)).toMatchObject({
    temperatureC: null,
    raining: false,
    description: 'clima indisponível',
  })
})
