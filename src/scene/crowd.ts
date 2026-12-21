import type { Archetype, Section } from '../api/types'
import { COUNTER, DOOR, HUB, INSIDE_DOOR, PAY_SPOT, QUEUE_SPOTS, SHELVES, WALK_X, dist, insideStore, type XZ } from './layout'

/** Raio em que uma pessoa percebe quem está à frente e desvia (corpo ~0,25 m + folga). */
const AVOID_R = 0.9
/** Abaixo desta distância (m) duas pessoas se afastam; é o "tamanho" de uma pessoa. */
const SEPARATION = 0.5
/** Chegou "perto o bastante" de um ponto de passagem (m). */
const WAYPOINT_R = 0.45
/** Móveis da loja que ninguém atravessa, nem desviando (centro e meia-largura/meia-fundura em metros). */
const OBSTACLES: { x: number; z: number; hx: number; hz: number }[] = [
  { x: -1, z: -1.25, hx: 1.57, hz: 0.79 }, // ilha central
  { x: -2.8, z: 1.9, hx: 1.15, hz: 0.625 }, // mesa de embalagem
  { x: COUNTER.pos[0], z: COUNTER.pos[1], hx: COUNTER.size[0] / 2, hz: COUNTER.size[1] / 2 },
  { x: -1.8, z: -4.35, hx: 3.95, hz: 0.275 }, // prateleiras do fundo
  { x: -5.35, z: 0.05, hx: 0.275, hz: 2.7 }, // prateleiras da esquerda
]
/** Lugares livres no piso onde espera quem chegou com a fila do caixa cheia (fora do caminho porta → balcão). */
export const HOLD_SPOTS: XZ[] = [
  [0.4, 0.9],
  [0.4, 2.1],
  [1.4, 3.15],
  [-0.7, 2.5],
  [-0.8, 0.7],
]
/** Por onde quem pagou sai do balcão: de lado, sem atravessar a fila. */
const PAY_EXIT: XZ = [3.1, -0.2]
/** Linha de trânsito do corredor dos fundos: 70 cm da de quem está olhando a prateleira e fora da ilha central. */
const BACK_LANE = -2.5

// Motor da "multidão": cada pessoa segue um roteiro (lista de passos). Nada aqui depende do Three.js,
// então dá para testar a lógica (fila, pagamento, saída) sem abrir um navegador.

export type BodyType = 'adult_m' | 'adult_f' | 'child' | 'elder'
export type Anim = 'idle' | 'walk' | 'browse' | 'pay'

export interface Look {
  body: BodyType
  shirt: string
  pants: string
  hair: string
  hairStyle: 'short' | 'long' | 'cap' | 'beret' | 'none'
  scale: number
  accessory: 'backpack' | 'handbag' | 'briefcase' | 'tote' | 'none'
}

export type Step =
  | { k: 'walk'; to: XZ; /** ponto de olhar a prateleira: escolhe um lugar livre ao longo dela ao começar */ shelf?: Section }
  | { k: 'wait'; t: number; face?: XZ; anim: 'idle' | 'browse' }
  | { k: 'queue' }
  | { k: 'pay'; t: number }

export type AgentKind = 'customer' | 'visitor' | 'decor' | 'pedestrian'

export type PetKind = 'dog' | 'small_dog' | 'cat'

/** Bichinho na guia: segue o dono (anda ao lado e um pouco à frente) sem entrar em nenhum roteiro próprio. */
export interface Pet {
  kind: PetKind
  coat: string
  accent: string
  x: number
  z: number
  heading: number
  /** fase da passada; avança com a distância andada */
  phase: number
  moving: boolean
  /** lado do dono em que o pet anda (+1 ou −1, no eixo X do dono) */
  side: 1 | -1
}

// Distância (em metros) entre dono e pet: quanto à frente e quanto ao lado, por tipo de bicho.
export const PET_LEASH: Record<PetKind, { ahead: number; side: number }> = {
  dog: { ahead: 0.8, side: 0.55 },
  small_dog: { ahead: 0.6, side: 0.5 },
  cat: { ahead: 0.5, side: 0.45 },
}
const PET_COATS: Record<PetKind, readonly [coat: string, accent: string][]> = {
  dog: [
    ['#d2a265', '#f1dfbd'],
    ['#4a3b32', '#8c735f'],
    ['#ece5d6', '#c9b9a0'],
    ['#2e2e33', '#6a6a72'],
    ['#a5693f', '#e3c9a4'],
  ],
  small_dog: [
    ['#f1e6d0', '#d4b98f'],
    ['#6a4a35', '#e4cfb4'],
    ['#23232a', '#8a8a94'],
    ['#d9b27a', '#fff2dc'],
  ],
  cat: [
    ['#e08a3c', '#f6d9b0'],
    ['#8c8f98', '#d8dbe0'],
    ['#2e2e33', '#80808a'],
    ['#efe9de', '#d6c8b0'],
  ],
}

export interface Agent {
  id: number
  kind: AgentKind
  archetype: Archetype | null
  look: Look
  x: number
  z: number
  heading: number
  steps: Step[]
  i: number
  timer: number
  speed: number
  anim: Anim
  carrying: boolean
  umbrella: boolean
  method?: 'PIX' | 'CARD'
  totalCents?: number
  bubble: string | null
  done: boolean
  queued: boolean
  walkPhase: number
  pet?: Pet
  /** há quanto tempo está parado esperando alguém sair da frente */
  blocked?: number
  /** depois de esperar demais, ignora os outros por um instante (evita travar para sempre) */
  ghost?: number
  /** vaga de espera escolhida (fila do caixa cheia) */
  hold?: XZ
  /** lugar reservado diante da prateleira enquanto olha os produtos */
  spot?: XZ
  /** loja fechou: segundos que faltam para sumir do mapa, mesmo que não tenha chegado à saída */
  leaveBy?: number
}

export interface SpawnRequest {
  kind: Exclude<AgentKind, 'pedestrian'>
  archetype: Archetype
  sections: Section[]
  method?: 'PIX' | 'CARD'
  totalCents?: number
}

const SHIRTS = ['#e39338', '#396cad', '#8da889', '#c65242', '#247578', '#e4d2b4', '#d17055', '#8497af', '#ab4566', '#6b665e']
const PANTS = ['#37474f', '#455a64', '#5d4037', '#283593', '#4e342e']
const HAIR = ['#2b1d14', '#5d4037', '#a1887f', '#e0b25c', '#212121', '#8d6e63']

type Rnd = () => number
const pick = <T>(arr: readonly T[], rnd: Rnd) => arr[Math.floor(rnd() * arr.length)]

export function makeLook(archetype: Archetype | null, rnd: Rnd = Math.random): Look {
  const female = rnd() < 0.5
  let body: BodyType = female ? 'adult_f' : 'adult_m'
  let scale = 0.95 + rnd() * 0.12
  let accessory: Look['accessory'] = 'none'
  let hairStyle: Look['hairStyle'] = female ? (rnd() < 0.6 ? 'long' : 'short') : rnd() < 0.2 ? 'none' : 'short'
  switch (archetype) {
    case 'STUDENT':
      if (rnd() < 0.5) {
        body = 'child'
        scale = 0.72 + rnd() * 0.06
      } else {
        scale = 0.92
      }
      accessory = 'backpack'
      if (rnd() < 0.25) hairStyle = 'cap'
      break
    case 'PARENT':
      accessory = 'handbag'
      break
    case 'PROFESSIONAL':
      accessory = 'briefcase'
      scale = 1.0 + rnd() * 0.1
      break
    case 'ARTIST':
      accessory = 'tote'
      hairStyle = 'beret'
      break
    default:
      if (rnd() < 0.2) {
        body = 'elder'
        scale = 0.93
      }
  }
  return {
    body,
    shirt: pick(SHIRTS, rnd),
    pants: pick(PANTS, rnd),
    hair: body === 'elder' ? '#d9d9d9' : pick(HAIR, rnd),
    hairStyle,
    scale,
    accessory,
  }
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Crowd {
  agents = new Map<number, Agent>()
  queue: Agent[] = []
  /** id de quem está sendo atendido no balcão (ou null) */
  serving: number | null = null
  pending: SpawnRequest[] = []
  version = 0
  maxAgents = 10
  pedestrianTarget = 4
  /** quem chegou ao caixa com a fila cheia, na ordem de chegada */
  waiting: Agent[] = []
  /** loja aberta? Fechada, ninguém novo aparece e quem está no mapa vai embora */
  open = true
  private nextId = 1
  private listeners = new Set<() => void>()

  constructor(private rnd: Rnd = Math.random) {}

  subscribe = (l: () => void) => {
    this.listeners.add(l)
    return () => {
      this.listeners.delete(l)
    }
  }
  getVersion = () => this.version
  private bump() {
    this.version++
    this.listeners.forEach((l) => l())
  }

  list(): Agent[] {
    return [...this.agents.values()]
  }

  customerCount() {
    return this.list().filter((a) => a.kind !== 'pedestrian').length
  }

  request(req: SpawnRequest) {
    if (!this.open) return // loja fechada não atende ninguém
    // visitantes "decorativos" nunca passam na frente de clientes que pagam
    if (req.kind === 'decor' && this.pending.length > 2) return
    this.pending.push(req)
    if (this.pending.length > 24) {
      const idx = this.pending.findIndex((p) => p.kind !== 'customer')
      this.pending.splice(idx >= 0 ? idx : 0, 1)
    }
  }

  /** Abre ou fecha a loja. Ao fechar, cancela fila e pedidos pendentes e manda todo mundo embora. */
  setOpen(open: boolean) {
    if (open === this.open) return
    this.open = open
    if (open) return
    this.pending = []
    this.waiting = []
    this.queue = []
    this.serving = null
    for (const a of this.agents.values()) this.sendHome(a)
    this.bump()
  }

  /** Troca o roteiro de uma pessoa por um caminho direto até a saída do mapa, com pressa. */
  private sendHome(a: Agent) {
    a.queued = false
    a.hold = undefined
    a.spot = undefined
    a.bubble = null
    a.timer = 0
    a.i = 0
    const side = a.x < 0 ? -1 : 1
    const steps: Step[] = []
    if (a.z > DOOR[1] - 0.5 || insideStore(a.x, a.z)) {
      // dentro da loja ou na calçada da frente: sai pela porta (se estiver dentro) e segue pela calçada até a esquina
      const lane = 5.12 + this.rnd() * 1.03
      if (insideStore(a.x, a.z)) {
        const doorX = DOOR[0] + (this.rnd() - 0.5) * 0.8
        steps.push({ k: 'walk', to: INSIDE_DOOR }, { k: 'walk', to: [doorX, DOOR[1]] }, { k: 'walk', to: [doorX, lane] })
      }
      steps.push({ k: 'walk', to: [side * WALK_X, lane] })
    }
    steps.push({ k: 'walk', to: [side * WALK_X, -9.2] })
    a.steps = steps
    a.speed = Math.min(a.speed * 1.6, 2.6)
    a.leaveBy = 30 // quem ainda estiver andando depois disso some (não fica ninguém "esquecido")
  }

  /** Chamado a cada frame: abre vagas para quem está na espera e mantém os pedestres. */
  update(raining: boolean, open = true) {
    this.setOpen(open)
    for (const a of this.agents.values()) a.umbrella = raining && a.id % 7 !== 0
    let changed = false
    while (this.open && this.pending.length && this.customerCount() < this.maxAgents && this.entranceClear()) {
      this.spawnFromRequest(this.pending.shift()!, raining)
      changed = true
    }
    const peds = this.list().filter((a) => a.kind === 'pedestrian').length
    for (let n = peds; this.open && n < this.pedestrianTarget; n++) {
      // primeira população espalhada pela calçada; depois, um por vez e só com a entrada livre
      const initial = this.version === 0
      if (!initial && !this.entranceClear()) break
      this.spawnPedestrian(raining, initial)
      changed = true
    }
    if (changed) this.bump()
  }

  /** Só entra gente nova quando ninguém está em cima dos pontos de entrada (evita "cachos" de gente saindo juntas). */
  private entranceClear() {
    for (const a of this.agents.values())
      for (const side of [-1, 1]) if (Math.hypot(a.x - side * WALK_X, a.z + 9.2) < 1.6) return false
    return true
  }

  private newAgent(kind: AgentKind, archetype: Archetype | null, steps: Step[], start: XZ, raining: boolean): Agent {
    const look = makeLook(archetype, this.rnd)
    const speed = (look.body === 'child' ? 1.0 : look.body === 'elder' ? 0.85 : 1.15) + this.rnd() * 0.25
    const id = this.nextId++
    const a: Agent = {
      id,
      kind,
      archetype,
      look,
      x: start[0],
      z: start[1],
      heading: 0,
      steps,
      i: 0,
      timer: 0,
      speed,
      anim: 'walk',
      carrying: false,
      umbrella: raining && id % 7 !== 0,
      bubble: null,
      done: false,
      queued: false,
      walkPhase: this.rnd() * 6,
    }
    this.agents.set(a.id, a)
    return a
  }

  private spawnFromRequest(req: SpawnRequest, raining: boolean) {
    const r = this.rnd
    const side = r() < 0.5 ? -1 : 1
    const lane = 5.12 + r() * 1.03
    const start: XZ = [side * WALK_X, -9.2]
    const exitSide = r() < 0.5 ? -1 : 1
    const exitLane = 5.12 + r() * 1.03
    const doorX = DOOR[0] + (r() - 0.5) * 0.8

    const steps: Step[] = [
      { k: 'walk', to: [side * WALK_X, lane] },
      { k: 'walk', to: [doorX, lane] },
      { k: 'walk', to: [doorX, DOOR[1]] },
      { k: 'walk', to: INSIDE_DOOR },
      { k: 'walk', to: HUB },
    ]
    const sections = req.sections.length ? req.sections : (['notebooks'] as Section[])
    const slow = req.archetype === 'ARTIST' ? 1.7 : 1
    // Corredores livres ao redor da ilha central e da mesa de embalagem.
    let aisle: 'back' | 'left' | null = null
    for (const s of sections.slice(0, 3)) {
      const nextAisle = s === 'bags' || s === 'office' ? 'left' : 'back'
      if (!aisle) {
        if (nextAisle === 'left') steps.push({ k: 'walk', to: [-4.2, 0.42] })
        else steps.push({ k: 'walk', to: [1.3, BACK_LANE] })
      } else if (aisle !== nextAisle) {
        steps.push({ k: 'walk', to: [-4.2, BACK_LANE] })
      }
      aisle = nextAisle
      const spot = SHELVES[s]
      steps.push({ k: 'walk', to: spot.browse, shelf: s })
      steps.push({ k: 'wait', t: (3 + r() * 3.5) * slow, face: spot.pos, anim: 'browse' })
    }
    steps.push({ k: 'walk', to: aisle === 'left' ? [-4.2, 0.42] : [1.3, BACK_LANE] }, { k: 'walk', to: HUB })
    if (req.kind === 'customer') {
      steps.push({ k: 'queue' }, { k: 'walk', to: PAY_SPOT }, { k: 'pay', t: 3 })
    }
    if (req.kind === 'customer') steps.push({ k: 'walk', to: PAY_EXIT })
    steps.push(
      { k: 'walk', to: INSIDE_DOOR },
      { k: 'walk', to: [doorX, DOOR[1]] },
      { k: 'walk', to: [doorX, exitLane] },
      {
        k: 'walk',
        to: [exitSide * WALK_X, exitLane],
      },
      { k: 'walk', to: [exitSide * WALK_X, -9.2] },
    )
    const a = this.newAgent(req.kind, req.archetype, steps, start, raining)
    a.method = req.method
    a.totalCents = req.totalCents
    return a
  }

  // Ocupa duas seções na primeira abertura sem gerar vendas nem alterar os indicadores.
  welcomeVisitors() {
    if (this.customerCount()) return
    for (const section of ['pens', 'office'] as const) {
      const agent = this.spawnFromRequest(
        { kind: 'decor', archetype: section === 'pens' ? 'STUDENT' : 'PARENT', sections: [section, 'art'] },
        false,
      )
      const shelf = SHELVES[section]
      agent.x = shelf.browse[0]
      agent.z = shelf.browse[1]
      agent.heading = section === 'pens' ? Math.PI : -Math.PI / 2
      agent.spot = shelf.browse
      agent.i = agent.steps.findIndex((step) => step.k === 'wait')
    }
    this.bump()
  }

  private spawnPedestrian(raining: boolean, scatter: boolean) {
    const r = this.rnd
    const side = r() < 0.5 ? -1 : 1
    const lane = 5.08 + r() * 1.05
    const from = side * WALK_X + (r() - 0.5) * 0.5
    const x0 = scatter ? (r() - 0.5) * 2 * WALK_X * 0.9 : from
    const a = this.newAgent(
      'pedestrian',
      null,
      [
        { k: 'walk', to: [x0, lane] },
        { k: 'walk', to: [-side * WALK_X, lane] },
        { k: 'walk', to: [-side * WALK_X, -9.2] },
      ],
      [x0, scatter ? lane : -9.2],
      raining,
    )
    a.speed = 1.0 + r() * 0.5
    // sempre há pelo menos um passeio com bichinho à vista; os demais pedestres têm 30% de chance
    const someoneHasPet = this.list().some((o) => o !== a && o.kind === 'pedestrian' && o.pet)
    if (!someoneHasPet || r() < 0.3) a.pet = this.makePet(a)
  }

  private makePet(owner: Agent): Pet {
    const r = this.rnd
    const roll = r()
    const kind: PetKind = roll < 0.5 ? 'dog' : roll < 0.85 ? 'small_dog' : 'cat'
    const [coat, accent] = pick(PET_COATS[kind], r)
    const pet: Pet = {
      kind,
      coat,
      accent,
      x: owner.x,
      z: owner.z,
      heading: owner.heading,
      phase: r() * 6,
      moving: false,
      side: r() < 0.5 ? 1 : -1,
    }
    const [x, z] = this.petAnchor(owner, pet)
    pet.x = x
    pet.z = z
    return pet
  }

  /** Onde o pet "quer" ficar: ao lado do dono e um pouco à frente, esticando a guia. */
  private petAnchor(owner: Agent, pet: Pet): XZ {
    const { ahead, side } = PET_LEASH[pet.kind]
    const s = Math.sin(owner.heading)
    const c = Math.cos(owner.heading)
    const lx = pet.side * side
    return [owner.x + lx * c + ahead * s, owner.z - lx * s + ahead * c]
  }

  private walkPet(owner: Agent, pet: Pet, dt: number) {
    const [tx, tz] = this.petAnchor(owner, pet)
    const dx = tx - pet.x
    const dz = tz - pet.z
    const d = Math.hypot(dx, dz)
    if (d > 2.5) {
      // ficou para trás (ex.: o dono fez uma curva fechada): reaparece junto do dono
      pet.x = tx
      pet.z = tz
      pet.moving = false
      return
    }
    // segue o ponto ideal com uma folguinha (a guia nunca é rígida) e no máximo 3,5 m/s
    const step = Math.min(d * (1 - Math.exp(-6 * dt)), 3.5 * dt)
    pet.moving = d > 0.03 && step / Math.max(dt, 1e-6) > 0.12
    if (pet.moving) {
      pet.x += (dx / d) * step
      pet.z += (dz / d) * step
      pet.phase += step * 7
    }
    const face = pet.moving ? Math.atan2(dx, dz) : owner.heading
    pet.heading += wrapAngle(face - pet.heading) * Math.min(1, dt * 10)
  }

  /** Avança uma pessoa `dt` segundos. */
  advance(a: Agent, dt: number) {
    if (a.done) return
    if (a.leaveBy !== undefined && (a.leaveBy -= dt) <= 0) {
      this.finish(a)
      return
    }
    this.moveAgent(a, dt)
    if (a.pet && !a.done) this.walkPet(a, a.pet, dt)
  }

  private moveAgent(a: Agent, dt: number) {
    const s = a.steps[a.i]
    if (!s) {
      this.finish(a)
      return
    }
    switch (s.k) {
      case 'walk': {
        a.anim = 'walk'
        if (s.shelf && !a.spot) {
          // reserva um lugar livre diante da prateleira (ela tem 2,5 m: cabem três pessoas sem se tocar)
          s.to = a.spot = this.freeShelfSpot(s.to, SHELVES[s.shelf].rotY === 0, a)
        }
        // ponto de passagem (há outro trecho a andar depois): basta chegar perto, senão todo mundo
        // que passa pelo mesmo ponto fica disputando o centímetro exato
        const passing = a.steps[a.i + 1]?.k === 'walk' || a.i === a.steps.length - 1 // o último é o ponto de saída do mapa
        if (!s.shelf && passing && dist([a.x, a.z], s.to) < WAYPOINT_R) {
          this.next(a)
          break
        }
        if (this.moveToward(a, s.to, dt)) this.next(a)
        break
      }
      case 'wait': {
        a.anim = s.anim
        if (s.face) this.turnToward(a, s.face, dt)
        a.timer += dt
        if (a.timer >= s.t) {
          a.spot = undefined
          this.next(a)
        }
        break
      }
      case 'queue': {
        if (!a.queued) {
          // fila cheia: espera num lugar livre do piso e entra na ordem de chegada
          if (!this.waiting.includes(a)) this.waiting.push(a)
          if (this.waiting[0] === a && this.queue.length < QUEUE_SPOTS.length) {
            this.waiting.shift()
            this.queue.push(a)
            a.queued = true
            a.hold = undefined
          } else {
            this.holdAt(a, dt)
            break
          }
        }
        const idx = this.queue.indexOf(a)
        const spot = QUEUE_SPOTS[Math.min(idx, QUEUE_SPOTS.length - 1)]
        if (dist([a.x, a.z], spot) > 0.06) {
          a.anim = 'walk'
          this.moveToward(a, spot, dt)
        } else {
          a.anim = 'idle'
          this.turnToward(a, [a.x, PAY_SPOT[1] - 5], dt)
        }
        if (idx === 0 && this.serving === null && dist([a.x, a.z], QUEUE_SPOTS[0]) < 0.3) {
          this.serving = a.id
          this.next(a)
        }
        break
      }
      case 'pay': {
        a.anim = 'pay'
        this.turnToward(a, [PAY_SPOT[0], PAY_SPOT[1] - 5], dt)
        if (a.timer === 0) a.bubble = a.method === 'PIX' ? 'Pix' : 'Cartão'
        a.timer += dt
        if (a.timer >= s.t) {
          a.bubble = a.totalCents ? 'Pago' : null
          a.carrying = true
          this.serving = null
          this.queue = this.queue.filter((q) => q !== a)
          this.next(a)
        }
        break
      }
    }
  }

  private next(a: Agent) {
    a.i++
    a.timer = 0
    if (a.i >= a.steps.length) this.finish(a)
  }

  private finish(a: Agent) {
    a.done = true
    this.queue = this.queue.filter((q) => q !== a)
    this.waiting = this.waiting.filter((q) => q !== a)
    if (this.serving === a.id) this.serving = null
    this.agents.delete(a.id)
    this.bump()
  }

  /** Lugar de olhar a prateleira que ninguém reservou: no centro ou 70 cm para cada lado ao longo dela. */
  private freeShelfSpot(base: XZ, alongX: boolean, me: Agent): XZ {
    for (const off of [0, 0.7, -0.7]) {
      const c: XZ = alongX ? [base[0] + off, base[1]] : [base[0], base[1] + off]
      if (this.free(c[0], c[1]) && !this.list().some((o) => o !== me && o.spot && dist(o.spot, c) < 0.62)) return c
    }
    return base
  }

  /** Vai até uma vaga livre do piso e espera ali (fila do caixa cheia). */
  private holdAt(a: Agent, dt: number) {
    if (!a.hold) a.hold = HOLD_SPOTS.find((s) => !this.list().some((o) => o !== a && o.hold === s))
    const spot = a.hold ?? [a.x, a.z]
    if (dist([a.x, a.z], spot) > 0.06) {
      a.anim = 'walk'
      this.moveToward(a, spot, dt)
    } else {
      a.anim = 'idle'
      this.turnToward(a, [PAY_SPOT[0], PAY_SPOT[1]], dt)
    }
  }

  /** Dá para pisar aqui? (móveis da loja e parede da fachada, com 15 cm de folga) */
  private free(x: number, z: number) {
    // fachada: só se atravessa pela porta
    if (Math.abs(z - DOOR[1]) < 0.3 && Math.abs(x) <= 6.3 && Math.abs(x - DOOR[0]) > 0.9) return false
    if (!insideStore(x, z)) return true
    return !OBSTACLES.some((o) => Math.abs(x - o.x) < o.hx + 0.15 && Math.abs(z - o.z) < o.hz + 0.15)
  }

  /**
   * Anda até `to` desviando de quem está no caminho: quem vê alguém logo à frente contorna pela direita
   * (nos encontros de frente os dois cedem para o próprio lado direito e se cruzam) e diminui o passo
   * perto do outro. Se não houver por onde desviar (móveis dos dois lados), espera; passados 2,5 s ignora
   * os outros por 1,2 s, para um aperto nunca travar a cena.
   */
  private moveToward(a: Agent, to: XZ, dt: number): boolean {
    const dx = to[0] - a.x
    const dz = to[1] - a.z
    const d = Math.hypot(dx, dz)
    let ux = d > 1e-6 ? dx / d : 0
    let uz = d > 1e-6 ? dz / d : 0
    // fwd: fração do passo para a frente; lat: desvio lateral (positivo = para a direita de quem anda)
    let fwd = 1
    let lat = 0
    if ((a.ghost ?? 0) > 0) a.ghost = (a.ghost ?? 0) - dt
    else if (d > 0.05) {
      let steer = 0
      let slow = 1
      for (const b of this.agents.values()) {
        if (b === a || b.done) continue
        const rx = b.x - a.x
        const rz = b.z - a.z
        const r = Math.hypot(rx, rz)
        if (r >= AVOID_R) continue
        const ahead = r < 1e-3 ? 1 : (rx * ux + rz * uz) / r
        if (ahead < 0.2) continue // atrás ou do lado: não atrapalha
        // lado do desvio: para longe de quem está do outro lado; se estiver em cima, desempata pelo id
        const lateral = rx * -uz + rz * ux
        const toLeft = Math.abs(lateral) > 0.04 ? lateral > 0 : a.id > b.id
        steer += (toLeft ? -1 : 1) * (0.4 + (1 - r / AVOID_R))
        // reduz o passo perto do outro, mas ainda chega ao destino; só para de vez quando vai encostar
        slow = Math.min(slow, r < 0.35 ? 0 : Math.max(0.15, (r - 0.35) / (AVOID_R - 0.35)))
      }
      if (steer !== 0) {
        const want = Math.max(-1, Math.min(1, steer * 1.2)) * 0.7
        const options: [number, number][] = [
          [slow, want],
          [slow, -want],
          [slow, 0],
        ]
        const pick = options.find(([f, l]) => {
          if (Math.hypot(f, l) < 0.08) return false
          const vx = ux * f - uz * l
          const vz = uz * f + ux * l
          return this.free(a.x + vx * 0.35, a.z + vz * 0.35)
        })
        if (pick) [fwd, lat] = pick
        else {
          // sem por onde desviar: espera (e depois de 2,5 s ignora os outros por um instante)
          a.anim = 'idle'
          a.blocked = (a.blocked ?? 0) + dt
          if (a.blocked > 2.5) {
            a.ghost = 1.2
            a.blocked = 0
          }
          return false
        }
      }
      a.blocked = 0
    }
    const vx = ux * fwd - uz * lat
    const vz = uz * fwd + ux * lat
    const step = a.speed * dt
    if (d > 0.02 && Math.hypot(vx, vz) > 0.05) {
      const target = Math.atan2(vx, vz)
      a.heading += wrapAngle(target - a.heading) * Math.min(1, dt * 10)
    }
    a.walkPhase += (dt * a.speed * Math.min(1, Math.hypot(vx, vz)) * 4.8) / a.look.scale
    if (lat === 0 && d <= step * fwd) {
      a.x = to[0]
      a.z = to[1]
      return true
    }
    let nx = a.x + vx * step
    let nz = a.z + vz * step
    // separação: quem está encostado em alguém é empurrado para fora (cada um só empurra a si mesmo)
    if ((a.ghost ?? 0) <= 0) {
      let px = 0
      let pz = 0
      for (const b of this.agents.values()) {
        if (b === a || b.done) continue
        const rx = a.x - b.x
        const rz = a.z - b.z
        const r = Math.hypot(rx, rz)
        if (r >= SEPARATION) continue
        const w = (SEPARATION - r) / SEPARATION
        if (r < 0.02) {
          px += Math.cos(a.id * 2.4) * w
          pz += Math.sin(a.id * 2.4) * w
        } else {
          px += (rx / r) * w
          pz += (rz / r) * w
        }
      }
      if ((px || pz) && this.free(nx + px * step, nz + pz * step)) {
        nx += px * step
        nz += pz * step
      }
    }
    a.x = nx
    a.z = nz
    return false
  }

  private turnToward(a: Agent, at: XZ, dt: number) {
    const target = Math.atan2(at[0] - a.x, at[1] - a.z)
    a.heading += wrapAngle(target - a.heading) * Math.min(1, dt * 8)
  }
}
