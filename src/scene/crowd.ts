import type { Archetype, Section } from '../api/types'
import { DOOR, PAY_SPOT, QUEUE_SPOTS, SHELVES, WALK_X, dist, insideStore, type XZ } from './layout'
import { clearPath, detour, free, FRONT_WALK, type Lane } from './navigation'

const WAYPOINT_R = 0.95
const ENTRY_X = DOOR[0] - 0.43
const EXIT_X = DOOR[0] + 0.43
// Na calçada, os dois sentidos usam faixas diferentes.
const sidewalkZ = (direction: number, r: Rnd) => (direction > 0 ? 5.12 : 6.12) + r() * 0.18
/** Lugares de espera fora do caminho porta → balcão, usados pelo caixa e pelas prateleiras. */
export const HOLD_SPOTS: XZ[] = [
  [0.4, 0.9],
  [0.4, 2.1],
  [1.4, 3.15],
  [-0.7, 2.5],
  [-0.8, 0.7],
]
/** Por onde quem pagou sai do balcão: de lado, sem atravessar a fila. */
const PAY_EXIT: XZ = [3.1, -0.2]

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
  | { k: 'walk'; to: XZ; shelf?: Section; door?: 'approach' | 'enter' | 'exit' }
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
  /** Próxima curva e tempo até a próxima tentativa se a passagem estiver bloqueada. */
  turn?: XZ
  retry?: number
  paidTime?: number
  /** Vaga de espera escolhida. */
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
  private entering?: Agent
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
    this.entering = undefined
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
    a.paidTime = undefined
    a.turn = undefined
    a.retry = undefined
    a.timer = 0
    a.i = 0
    const side = a.x < 0 ? -1 : 1
    const steps: Step[] = []
    if (a.z > DOOR[1] - 0.5 || insideStore(a.x, a.z)) {
      // dentro da loja ou na calçada da frente: sai pela porta (se estiver dentro) e segue pela calçada até a esquina
      const lane = sidewalkZ(side, this.rnd)
      if (Math.abs(a.x) < 6 && a.z < FRONT_WALK) {
        steps.push({ k: 'walk', to: [EXIT_X, lane], door: 'exit' })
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
      for (const side of [-1, 1]) if (Math.hypot(a.x - side * WALK_X, a.z + 9.2) < 3.6) return false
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
    const lane = sidewalkZ(-side, r)
    const start: XZ = [side * WALK_X, -9.2]
    const exitSide = r() < 0.5 ? -1 : 1
    const exitLane = sidewalkZ(exitSide, r)
    const steps: Step[] = [
      { k: 'walk', to: [side * WALK_X, lane] },
      { k: 'walk', to: [ENTRY_X, lane], door: 'approach' },
      { k: 'walk', to: [ENTRY_X, 2.25], door: 'enter' },
    ]
    const sections = req.sections.length ? req.sections : (['notebooks'] as Section[])
    const slow = req.archetype === 'ARTIST' ? 1.7 : 1
    for (const s of sections.slice(0, 3)) {
      const spot = SHELVES[s]
      steps.push({ k: 'walk', to: spot.browse, shelf: s })
      steps.push({ k: 'wait', t: (3 + r() * 3.5) * slow, face: spot.pos, anim: 'browse' })
    }
    if (req.kind === 'customer') {
      steps.push({ k: 'queue' }, { k: 'walk', to: PAY_SPOT }, { k: 'pay', t: 3 }, { k: 'walk', to: PAY_EXIT })
    }
    steps.push(
      { k: 'walk', to: [EXIT_X, exitLane], door: 'exit' },
      { k: 'walk', to: [exitSide * WALK_X, exitLane] },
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
    const lane = sidewalkZ(-side, r)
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
    if (a.paidTime !== undefined && (a.paidTime -= dt) <= 0) {
      a.bubble = null
      a.paidTime = undefined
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
        // Uma pessoa por vez na aproximação da porta, deixando a outra faixa livre para quem sai.
        if (this.entering === a && a.z < DOOR[1]) this.entering = undefined
        if (s.door === 'approach' && dist([a.x, a.z], s.to) < 2.15) {
          if (this.entering && this.entering !== a) {
            a.anim = 'idle'
            break
          }
          this.entering = a
        }
        if (s.shelf && !a.spot) {
          // Nunca reutiliza a vaga central quando todas as vagas estão ocupadas.
          const spot = this.freeShelfSpot(s.to, SHELVES[s.shelf].rotY === 0, a)
          if (!spot) {
            this.holdAt(a, dt)
            break
          }
          a.hold = a.turn = undefined
          s.to = a.spot = spot
        }
        // Só a prateleira e o caixa exigem chegar ao ponto exato.
        const passing = !s.shelf && a.steps[a.i + 1]?.k !== 'pay'
        const reached = s.door === 'exit' ? a.z >= FRONT_WALK : dist([a.x, a.z], s.to) < WAYPOINT_R
        if (passing && reached) {
          this.next(a)
          break
        }
        const lane = s.door === 'enter' || s.door === 'exit' ? s.door : insideStore(...s.to) ? 'store' : 'sidewalk'
        if (this.moveToward(a, s.to, dt, lane)) this.next(a)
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
            a.hold = a.turn = undefined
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
          a.bubble = 'Pago'
          a.paidTime = 2.5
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
    a.turn = undefined
    a.retry = undefined
    a.i++
    a.timer = 0
    if (a.i >= a.steps.length) this.finish(a)
  }

  private finish(a: Agent) {
    a.done = true
    if (this.entering === a) this.entering = undefined
    this.queue = this.queue.filter((q) => q !== a)
    this.waiting = this.waiting.filter((q) => q !== a)
    if (this.serving === a.id) this.serving = null
    this.agents.delete(a.id)
    this.bump()
  }

  /** Lugar de olhar a prateleira que ninguém reservou: no centro ou 85 cm para cada lado ao longo dela. */
  private freeShelfSpot(base: XZ, alongX: boolean, me: Agent): XZ | undefined {
    for (const off of [0, 0.85, -0.85]) {
      const c: XZ = alongX ? [base[0] + off, base[1]] : [base[0], base[1] + off]
      if (free(c[0], c[1]) && !this.list().some((o) => o !== me && o.spot && dist(o.spot, c) < 0.8)) return c
    }
  }

  /** Vai até uma vaga livre do piso e espera ali. */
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

  private moveToward(a: Agent, to: XZ, dt: number, lane: Lane = 'store'): boolean {
    if (a.retry && (a.retry -= dt) > 0) {
      a.anim = 'idle'
      return false
    }
    const others = this.list().filter((b) => b !== a)
    let target = a.turn ?? to
    if (!clearPath(a, target[0], target[1], others, lane)) {
      if (a.turn && clearPath(a, to[0], to[1], others, lane)) a.turn = to
      else a.turn = detour(a, to, others, lane)
      if (!a.turn) {
        a.anim = 'idle'
        a.retry = 0.2
        return false
      }
      target = a.turn
    }
    const dx = target[0] - a.x
    const dz = target[1] - a.z
    const d = Math.hypot(dx, dz)
    const step = Math.min(d, a.speed * dt)
    if (d > 0.02) a.heading += wrapAngle(Math.atan2(dx, dz) - a.heading) * Math.min(1, dt * 10)
    a.walkPhase += step * 4.8 / a.look.scale
    if (step === d) {
      a.x = target[0]
      a.z = target[1]
      a.turn = undefined
      return target === to
    }
    a.x += dx * step / d
    a.z += dz * step / d
    return false
  }

  private turnToward(a: Agent, at: XZ, dt: number) {
    const target = Math.atan2(at[0] - a.x, at[1] - a.z)
    a.heading += wrapAngle(target - a.heading) * Math.min(1, dt * 8)
  }
}
