import type { Environment } from '../api/types'

// Apenas no Vite, durante a atualização de uma API antiga. Nunca transmite dados da conta.
const endpoint =
  'https://api.open-meteo.com/v1/forecast?latitude=-23.4288&longitude=-46.7138' +
  '&current=temperature_2m,precipitation,weather_code,cloud_cover,sunshine_duration' +
  '&daily=sunrise,sunset&timezone=America/Sao_Paulo&forecast_days=1'

function interpret(raw: number, mm: number, clouds: number, sunSeconds: number) {
  const wet = (raw >= 51 && raw <= 67) || (raw >= 80 && raw <= 82) || raw >= 95
  if (mm >= 0.2) {
    const weatherCode = wet ? raw : 61
    let description = 'chuva'
    if (weatherCode >= 95) description = 'tempestade'
    else if (weatherCode >= 80) description = 'pancadas de chuva'
    else if (weatherCode < 61) description = 'garoa'
    return { raining: true, weatherCode, description }
  }
  let weatherCode = raw
  if (sunSeconds >= 720 && (wet || raw <= 3)) weatherCode = 1
  else if (wet) weatherCode = clouds < 20 ? 0 : clouds < 85 ? 2 : 3
  else if (raw === 1) weatherCode = 0

  const description =
    raw === 45 || raw === 48
      ? 'neblina'
      : (['céu limpo', 'predomínio de sol', 'parcialmente nublado'][weatherCode] ?? 'nublado')
  return { raining: false, weatherCode, description }
}

export async function localForecast(environment: Environment): Promise<Environment> {
  const local = { ...environment, location: 'Parque Taipas' }
  try {
    const res = await fetch(endpoint, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(6000),
    })
    if (!res.ok) throw Error()
    const { current: c, daily } = await res.json()
    if (![c.precipitation, c.weather_code, c.cloud_cover, c.sunshine_duration, c.temperature_2m].every(Number.isFinite))
      throw Error()
    return {
      ...local,
      source: 'open-meteo',
      sunrise: daily.sunrise[0].slice(11, 16),
      sunset: daily.sunset[0].slice(11, 16),
      temperatureC: c.temperature_2m,
      precipitationMm: c.precipitation,
      ...interpret(c.weather_code, c.precipitation, c.cloud_cover, c.sunshine_duration),
    }
  } catch {
    return {
      ...local,
      source: 'indisponível',
      temperatureC: null,
      precipitationMm: 0,
      raining: false,
      weatherCode: -1,
      description: 'clima indisponível',
    }
  }
}
