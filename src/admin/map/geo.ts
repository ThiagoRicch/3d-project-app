import type { Feature, FeatureCollection, Geometry, Polygon, MultiPolygon, Position } from 'geojson'

/** Enquadramento do Brasil continental + ilhas (mesmo recorte do mapa do tech-api, com folga a leste). */
export const BRAZIL_BOUNDS: [[number, number], [number, number]] = [
  [-74.2, -34.0],
  [-34.0, 5.6],
]

/** América do Sul inteira (Terra do Fogo até o Caribe colombiano/venezuelano). */
export const SOUTH_AMERICA_BOUNDS: [[number, number], [number, number]] = [
  [-82.0, -56.5],
  [-34.0, 13.5],
]

const IBGE = 'https://servicodados.ibge.gov.br/api'
const MESH = 'formato=application/vnd.geo+json&qualidade=minima'

const cache = new Map<string, Promise<unknown>>()
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  let p = cache.get(key) as Promise<T> | undefined
  if (!p) {
    p = load().catch((e) => {
      cache.delete(key) // deixa tentar de novo se a rede falhou
      throw e
    })
    cache.set(key, p)
  }
  return p
}

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`IBGE respondeu ${r.status}`)
  return (await r.json()) as T
}

type Fc = FeatureCollection<Geometry, { codarea: string }>

/** Contorno do país (para esconder o resto do mundo). */
export const loadCountry = () => once('country', () => getJson<Fc>(`${IBGE}/v3/malhas/paises/BR?${MESH}`))

/** As 27 UFs (properties.codarea = código do estado). */
export const loadStates = () => once('states', () => getJson<Fc>(`${IBGE}/v3/malhas/paises/BR?intrarregiao=UF&${MESH}`))

/** Todos os municípios de um estado (properties.codarea = código do município). */
export const loadMunicipalities = (stateCode: string) =>
  once(`mun-mesh-${stateCode}`, () => getJson<Fc>(`${IBGE}/v3/malhas/estados/${stateCode}?intrarregiao=municipio&${MESH}`))

/** Nomes dos municípios (id = codarea). */
export const loadMunicipalityNames = (stateCode: string) =>
  once(`mun-names-${stateCode}`, async () => {
    const list = await getJson<{ id: number; nome: string }[]>(`${IBGE}/v1/localidades/estados/${stateCode}/municipios`)
    return new Map(list.map((m) => [String(m.id), m.nome]))
  })

// ---------------------------------------------------------------------------

type Ring = Position[]

function polygonsOf(geometry: Geometry): Position[][][] {
  if (geometry.type === 'Polygon') return [(geometry as Polygon).coordinates]
  if (geometry.type === 'MultiPolygon') return (geometry as MultiPolygon).coordinates
  return []
}

function signedArea(ring: Ring): number {
  let a = 0
  for (let i = 0, n = ring.length - 1; i < n; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
  return a / 2
}

/** Garante o sentido do anel: o fundo gira num sentido e os "buracos" no outro. */
function wound(ring: Ring, positive: boolean): Ring {
  return signedArea(ring) > 0 === positive ? ring : [...ring].reverse()
}

const WORLD: Ring = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]

/**
 * "Máscara": um polígono do mundo inteiro com buracos no formato do que deve ficar visível.
 * Pintada com a cor do fundo da página, ela faz sumir tudo que não é Brasil (ou, no zoom
 * de um estado, tudo que não é aquele estado).
 */
export function maskAround(features: Feature<Geometry>[]): Feature<Polygon> {
  const holes = features.flatMap((f) => polygonsOf(f.geometry).map((p) => wound(p[0], false)))
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [wound(WORLD, true), ...holes] },
  }
}

export function boundsOf(features: Feature<Geometry>[]): [[number, number], [number, number]] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const f of features) {
    for (const poly of polygonsOf(f.geometry)) {
      for (const [x, y] of poly[0]) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  return [[minX, minY], [maxX, maxY]]
}
