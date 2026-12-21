import { STREET_CENTER_Z, STREET_LAMPS } from './layout'
import { CAR, CROSSINGS } from './traffic'

// Semáforos de braço: um mastro numa esquina, com um braço sobre a pista para cada via. Em vez de um poste
// por sentido (16), cada cruzamento tem só DOIS mastros, em esquinas opostas, e cada mastro serve duas vias:
//   - a via que chega perto dele (a cabeça fica perto, antes do cruzamento);
//   - a via que passa por ele depois do cruzamento (a cabeça fica do outro lado).
// Assim cada um dos 4 sentidos tem exatamente uma cabeça, sobre a faixa dos carros.

/** Distância do centro do cruzamento até o mastro (a calçada começa em 2,75 m). */
export const POLE_OFFSET = 3.15
export const ARM_HEIGHT = 5.1

export interface Head {
  /** posição da cabeça (sobre o centro da faixa dos carros) */
  x: number
  z: number
  /** rua no eixo Z? e sentido de quem a obedece */
  alongZ: boolean
  dir: 1 | -1
  /** para onde as lentes olham: contra o sentido de quem chega */
  faceX: number
  faceZ: number
}

export interface Mast {
  x: number
  z: number
  heads: Head[]
}

/** Os 4 cruzamentos que têm tráfego: centros (x, z). */
export const INTERSECTIONS: [number, number][] = CROSSINGS.flatMap((b) =>
  CROSSINGS.map((a) => [b, STREET_CENTER_Z + a] as [number, number]),
)

export function buildMasts(): Mast[] {
  const masts: Mast[] = []
  for (const [ox, oz] of INTERSECTIONS) {
    // Lado leste usa a diagonal SO+NE; lado oeste, NO+SE: nenhum mastro cai ao lado do poste de luz da loja.
    const corners: [number, number][] = ox > 0 ? [[-1, 1], [1, -1]] : [[-1, -1], [1, 1]]
    for (const [sx, sz] of corners) {
      const px = ox + sx * POLE_OFFSET
      const pz = oz + sz * POLE_OFFSET
      // rua no eixo X: sentido = sz (quem anda +X fica na faixa do sul, +Z)
      const dx = sz as 1 | -1
      // rua no eixo Z: nas esquinas SO/NE a cabeça fica depois do cruzamento (sentido = sz); nas NO/SE, antes (−sz)
      const dz = (sx === -sz ? sz : -sz) as 1 | -1
      masts.push({
        x: px,
        z: pz,
        heads: [
          { x: px, z: oz + dx * CAR.lane, alongZ: false, dir: dx, faceX: -dx, faceZ: 0 },
          { x: ox - dz * CAR.lane, z: pz, alongZ: true, dir: dz, faceX: 0, faceZ: -dz },
        ],
      })
    }
  }
  return masts
}

export const MASTS = buildMasts()

/** Menor distância entre um mastro e um poste de luz da rua. */
export function nearestLampDistance(m: Mast) {
  return Math.min(...STREET_LAMPS.map(([x, z]) => Math.hypot(m.x - x, m.z - z)))
}
