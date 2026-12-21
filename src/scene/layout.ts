import type { Section } from '../api/types'

// Mapa da maquete (1 unidade = 1 metro). Vista de cima: x para a direita, z para "perto da câmera".
// A loja é um corte (as duas paredes do fundo existem; as da frente ficam abertas para vermos dentro).

export type XZ = [number, number]

export const STORE = { x0: -6, x1: 6, z0: -5, z1: 4, wallH: 3.2, floorH: 0.15 }
export const ROOF = { width: 12.65, depth: 9.67, centerZ: -0.5 }

// Cada volume da copa é uma esfera no espaço local da árvore.
export const CROWN = [
  { x: 0, y: 2.2, z: 0, radius: 1.15 },
  { x: -0.68, y: 2.67, z: -0.28, radius: 0.89 },
  { x: 0.5, y: 2.9, z: 0.2, radius: 0.87 },
]

// Nas laterais, orientar o eixo mais longo da copa ao longo do canteiro.
// A largura é independente da altura para manter livre a passagem na calçada.
export const SIDE_TREE_WIDTH_SCALE = 0.59
export const TREES: [x: number, z: number, scale: number, lateral?: boolean][] = [
  [-7.36, 2.65, 0.82, true],
  [-7.36, -3.44, 0.9, true],
  [7.36, -3.88, 0.91, true],
  [7.36, 2.68, 0.76, true],
  [-5.1, -7.4, 1.23],
  [-1, -7.54, 0.94],
  [3.42, -7.51, 1.25],
  [7.21, -7.46, 0.88],
  [-16, 3.9, 1],
  [16, 3.92, 1.05],
  [-16, -7.42, 0.93],
  [16, -7.47, 1.26],
  [-7.8, 14.6, 1],
  [8.2, 14.5, 0.9],
  [-4.9, 14.6, 0.94],
  [1.62, -17.9, 1],
]

export const DOOR: XZ = [3, 4]
export const SIDEWALK = { z0: 4, z1: 7, h: 0.06 }
export const ROAD = { z0: 7, z1: 12.5 }
/** Eixo (em z) da primeira fileira de ruas: ruas e veículos medem as faixas a partir daqui. */
export const STREET_CENTER_Z = -2.25
/** Postes de luz da calçada da frente da loja (x, z). */
export const STREET_LAMPS: [x: number, z: number][] = [
  [-7, 6.7],
  [7.2, 6.7],
]

export const SECTION_COLOR: Record<Section, string> = {
  notebooks: '#ffab91',
  pens: '#7986cb',
  art: '#ce93d8',
  office: '#80cbc4',
  bags: '#ffb74d',
}

/** Onde cada prateleira fica, para onde ela "olha" e onde o cliente para para escolher. */
export const SHELVES: Record<Section, { pos: XZ; rotY: number; size: [number, number]; browse: XZ }> = {
  notebooks: { pos: [-4.5, -4.35], rotY: 0, size: [2.5, 0.55], browse: [-4.5, -3.2] },
  pens: { pos: [-1.8, -4.35], rotY: 0, size: [2.5, 0.55], browse: [-1.8, -3.2] },
  art: { pos: [0.9, -4.35], rotY: 0, size: [2.5, 0.55], browse: [0.9, -3.2] },
  office: { pos: [-5.35, -1.4], rotY: Math.PI / 2, size: [2.5, 0.55], browse: [-4.2, -1.4] },
  bags: { pos: [-5.35, 1.5], rotY: Math.PI / 2, size: [2.5, 0.55], browse: [-4.2, 1.5] },
}

export const COUNTER = { pos: [4.5, -1.55] as XZ, size: [2.9, 0.85] as [number, number], h: 1.0 }
export const ATTENDANT: XZ = [4.5, -2.43]
export const PAY_SPOT: XZ = [4.5, -0.55]
export const QUEUE_SPOTS: XZ[] = [
  [4.5, 0.45],
  [4.5, 1.35],
  [4.5, 2.25],
]
export const HUB: XZ = [1.3, 0.7]
export const INSIDE_DOOR: XZ = [3, 3.1]
export const PACKING_TABLE: XZ = [-2.8, 1.9]

export const WALK_X = 8.36 // centro das calçadas laterais

export function dist(a: XZ, b: XZ) {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

export function insideStore(x: number, z: number) {
  return x > STORE.x0 && x < STORE.x1 && z > STORE.z0 && z < STORE.z1 + 0.05
}

/** Altura do chão sob um ponto (piso da loja é mais alto que a calçada). */
export function groundY(x: number, z: number) {
  if (insideStore(x, z)) return STORE.floorH
  if (z >= SIDEWALK.z0 && z <= SIDEWALK.z1) return SIDEWALK.h
  if (Math.abs(x) < 9.25 && z >= -11.5 && z <= 7) return SIDEWALK.h
  return 0
}
