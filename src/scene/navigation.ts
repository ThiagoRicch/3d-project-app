import { COUNTER, DOOR, PACKING_TABLE, STORE, type XZ } from './layout'

/** Distância mínima entre centros, incluindo os braços e a sacola. */
const SEPARATION = 0.66
const SIDEWALK_GAP = 0.54
export const FRONT_WALK = 4.75
const OBSTACLES = [
  { x: -1, z: -1.25, hx: 1.57, hz: 0.79 },
  { x: PACKING_TABLE[0], z: PACKING_TABLE[1], hx: 1.15, hz: 0.625 },
  { x: COUNTER.pos[0], z: COUNTER.pos[1], hx: COUNTER.size[0] / 2, hz: COUNTER.size[1] / 2 },
  { x: -1.8, z: -4.35, hx: 3.95, hz: 0.275 },
  // Inclui o canto sem saída entre a estante lateral e a de cadernos.
  { x: -5.35, z: -0.75, hx: 0.275, hz: 3.5 },
]

export function free(x: number, z: number) {
  if (Math.abs(z - DOOR[1]) < 0.32 && Math.abs(x) <= 6.3 && Math.abs(x - DOOR[0]) > 0.76) return false
  if (z >= STORE.z1 || Math.abs(x) > 6.3) return true
  if (x < STORE.x0 + 0.25 || x > STORE.x1 - 0.25 || z < STORE.z0 + 0.25) return false
  return !OBSTACLES.some((o) => Math.abs(x - o.x) < o.hx + 0.12 && Math.abs(z - o.z) < o.hz + 0.12)
}

// Só a pessoa que está atravessando a porta entra no respectivo lado do vão.
export type Lane = 'enter' | 'exit' | 'sidewalk' | 'store'
function inLane(x: number, z: number, lane: Lane) {
  if (Math.abs(x) > 6.3) return true
  if (lane === 'sidewalk') return z >= FRONT_WALK
  if (lane === 'store') return z <= 3.65
  if (z < 3.25 || z >= FRONT_WALK) return true
  const offset = (x - DOOR[0]) * (lane === 'enter' ? -1 : 1)
  const extra = Math.max(0, Math.abs(z - DOOR[1]) - 0.35)
  return offset >= 0.35 - extra && offset <= 0.76 + extra
}

type Person = { x: number; z: number }

/** Verifica o trecho antes de andar, inclusive quando o passo termina exatamente no destino. */
export function clearPath(me: Person, x: number, z: number, others: Person[], lane: Lane) {
  const dx = x - me.x
  const dz = z - me.z
  const length2 = dx * dx + dz * dz
  const gap = lane === 'sidewalk' ? SIDEWALK_GAP : SEPARATION
  for (const b of others) {
    const rx = b.x - me.x
    const rz = b.z - me.z
    // Nos trechos longos da calçada só é preciso antecipar o próximo 1,5 m.
    if (lane === 'sidewalk' && rx * rx + rz * rz > 1.5 ** 2) continue
    const dot = rx * dx + rz * dz
    if (dot <= 0) continue // sempre pode se afastar de alguém
    const t = Math.min(1, dot / length2)
    if ((rx - dx * t) ** 2 + (rz - dz * t) ** 2 < gap ** 2) return false
  }
  if (lane === 'sidewalk') {
    const sameSide = Math.abs(x) > 6.3 && x * me.x > 0 && Math.abs(me.x) > 6.3
    if (Math.min(z, me.z) >= FRONT_WALK || sameSide) return true
  }
  const n = Math.max(1, Math.ceil(Math.sqrt(length2) / 0.1))
  for (let i = 1; i <= n; i++) {
    const sx = me.x + dx * i / n
    const sz = me.z + dz * i / n
    if (!free(sx, sz) || !inLane(sx, sz, lane)) return false
  }
  return true
}

// Grade de 20 cm cobrindo a loja e as calçadas. Só é consultada quando a reta está obstruída.
const CELL = 0.2
const WIDTH = 101
const HEIGHT = 86
const col = (x: number) => Math.round(x / CELL) + 50
const row = (z: number) => Math.round(z / CELL) + 50
const xAt = (i: number) => (i % WIDTH - 50) * CELL
const zAt = (i: number) => (Math.floor(i / WIDTH) - 50) * CELL
function makeFloor(lane: Lane) {
  const floor = new Int16Array(WIDTH * HEIGHT)
  for (let i = 0; i < floor.length; i++) {
    const x = xAt(i)
    const z = zAt(i)
    if (Math.abs(x) > 9.6 || z < -9.6 || z > 6.6 || !free(x, z) || !inLane(x, z, lane)) floor[i] = -1
  }
  return floor
}
const floors = { enter: makeFloor('enter'), exit: makeFloor('exit'), sidewalk: makeFloor('sidewalk'), store: makeFloor('store') }
// Reutiliza os buffers entre buscas. -1 indica obstáculo e 0 indica célula ainda não visitada.
const frontier = new Int16Array(WIDTH * HEIGHT)
const parent = new Int16Array(WIDTH * HEIGHT)
const directions = [1, -1, WIDTH, -WIDTH]

/** Busca em largura até a vaga ou o ponto acessível mais próximo dela.
 * Retorna só a primeira curva visível, pois a multidão muda enquanto a pessoa anda. */
export function detour(me: Person, to: XZ, others: Person[], lane: Lane): XZ | undefined {
  parent.set(floors[lane])
  const clearance = lane === 'sidewalk' ? 0.56 : 0.72
  for (const b of others) {
    const radius2 = Math.min(clearance ** 2, (me.x - b.x) ** 2 + (me.z - b.z) ** 2) - 1e-8
    for (let j = row(b.z) - 4; j <= row(b.z) + 4; j++) {
      for (let i = col(b.x) - 4; i <= col(b.x) + 4; i++) {
        const cell = j * WIDTH + i
        if ((xAt(cell) - b.x) ** 2 + (zAt(cell) - b.z) ** 2 < radius2) parent[cell] = -1
      }
    }
  }
  const start = row(me.z) * WIDTH + col(me.x)
  const goal = row(to[1]) * WIDTH + col(to[0])
  let best = start
  let distance = (me.x - to[0]) ** 2 + (me.z - to[1]) ** 2
  parent[start] = start
  let tail = 0
  // A posição real pode cair entre células ou junto a uma quina de móvel.
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      const next = start + dz * WIDTH + dx
      if (parent[next] !== 0 || !clearPath(me, xAt(next), zAt(next), others, lane)) continue
      parent[next] = start
      frontier[tail++] = next
    }
  }
  for (let head = 0; head < tail; head++) {
    const here = frontier[head]
    if (here === goal) {
      best = here
      break
    }
    const d = (xAt(here) - to[0]) ** 2 + (zAt(here) - to[1]) ** 2
    if (d < distance) {
      best = here
      distance = d
    }
    for (const offset of directions) {
      const next = here + offset
      if (parent[next] !== 0) continue
      parent[next] = here
      frontier[tail++] = next
    }
  }
  for (let i = best; i !== start; i = parent[i]) {
    const x = xAt(i)
    const z = zAt(i)
    if (clearPath(me, x, z, others, lane)) return [x, z]
  }
}
