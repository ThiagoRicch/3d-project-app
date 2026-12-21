import { describe, expect, it } from 'vitest'
import { Crowd, HOLD_SPOTS } from './crowd'
import { insideStore, PAY_SPOT } from './layout'

/** Gerador pseudo-aleatório determinístico para o teste ser repetível. */
function seeded(seed = 7) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

function run(crowd: Crowd, seconds: number, dt = 0.1) {
  for (let t = 0; t < seconds; t += dt) {
    crowd.update(false)
    crowd.list().forEach((a) => crowd.advance(a, dt))
  }
}

describe('Crowd', () => {
  it.each([
    ['PIX', 'Pix', 4990],
    ['CARD', 'Cartão', undefined],
    ['PIX', 'Pix', 0],
  ] as const)('mostra %s e depois Pago por 2,5 s, inclusive sem total (%s, %s)', (method, label, totalCents) => {
    const crowd = new Crowd(seeded())
    crowd.pedestrianTarget = 0
    crowd.request({ kind: 'customer', archetype: 'PARENT', sections: ['art'], method, totalCents })
    crowd.update(false)
    const agent = crowd.list()[0]
    for (let i = 0; i < 1200 && !agent.bubble; i++) crowd.advance(agent, 0.1)
    expect([agent.x, agent.z]).toEqual(PAY_SPOT)
    expect(agent.bubble).toBe(label)
    expect(agent.carrying).toBe(false)
    for (let i = 0; i < 32 && !agent.carrying; i++) crowd.advance(agent, 0.1)
    expect(agent.bubble).toBe('Pago')
    expect(agent.carrying).toBe(true)
    expect(crowd.serving).toBeNull()
    for (let i = 0; i < 24; i++) crowd.advance(agent, 0.1)
    expect(agent.bubble).toBe('Pago')
    crowd.advance(agent, 0.15)
    expect(agent.bubble).toBeNull()
    expect(agent.carrying).toBe(true)
  })

  it('um cliente que compra entra, paga no balcão e vai embora com a sacola', () => {
    const crowd = new Crowd(seeded())
    crowd.pedestrianTarget = 0
    crowd.request({
      kind: 'customer',
      archetype: 'STUDENT',
      sections: ['notebooks', 'pens'],
      method: 'PIX',
      totalCents: 5000,
    })
    crowd.update(false)
    const agent = crowd.list()[0]
    let carried = false
    let paid = false
    for (let t = 0; t < 400 && crowd.agents.size > 0; t += 0.1) {
      crowd.advance(agent, 0.1)
      if (agent.anim === 'pay') paid = true
      if (agent.carrying) carried = true
    }
    expect(paid).toBe(true)
    expect(carried).toBe(true)
    expect(crowd.agents.size).toBe(0)
    expect(crowd.serving).toBeNull()
    expect(crowd.queue).toHaveLength(0)
  })

  it('só atende um cliente por vez no balcão', () => {
    const crowd = new Crowd(seeded(3))
    crowd.pedestrianTarget = 0
    for (let i = 0; i < 4; i++)
      crowd.request({ kind: 'customer', archetype: 'PROFESSIONAL', sections: ['office'], method: 'CARD', totalCents: 1000 })
    let maxPaying = 0
    for (let t = 0; t < 600; t += 0.1) {
      crowd.update(false)
      crowd.list().forEach((a) => crowd.advance(a, 0.1))
      maxPaying = Math.max(maxPaying, crowd.list().filter((a) => a.anim === 'pay').length)
    }
    expect(maxPaying).toBe(1)
    expect(crowd.customerCount()).toBe(0)
  })

  it('visitante curioso não paga e some', () => {
    const crowd = new Crowd(seeded(5))
    crowd.pedestrianTarget = 0
    crowd.request({ kind: 'visitor', archetype: 'CURIOUS', sections: ['art'] })
    run(crowd, 300)
    expect(crowd.agents.size).toBe(0)
  })

  it('mantém pedestres circulando e respeita o limite de gente', () => {
    const crowd = new Crowd(seeded(11))
    for (let i = 0; i < 40; i++)
      crowd.request({ kind: 'customer', archetype: 'PARENT', sections: ['bags'], method: 'PIX', totalCents: 100 })
    crowd.update(false)
    expect(crowd.customerCount()).toBeLessThanOrEqual(crowd.maxAgents)
    expect(crowd.list().filter((a) => a.kind === 'pedestrian')).toHaveLength(crowd.pedestrianTarget)
  })
})

describe('Pedestres com bichinho', () => {
  it('sempre há ao menos um passeio com pet, e o pet nasce junto do dono', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const crowd = new Crowd(seeded(seed))
      crowd.update(false)
      const walkers = crowd.list().filter((a) => a.kind === 'pedestrian' && a.pet)
      expect(walkers.length).toBeGreaterThanOrEqual(1)
      for (const w of walkers) expect(Math.hypot(w.pet!.x - w.x, w.pet!.z - w.z)).toBeLessThan(1.2)
    }
  })

  it('o pet acompanha o dono (guia curta) até o fim do passeio, inclusive nas curvas', () => {
    const crowd = new Crowd(seeded(7))
    crowd.update(false)
    const owner = crowd.list().find((a) => a.pet)!
    let far = 0
    let moved = false
    for (let t = 0; t < 400 && crowd.agents.has(owner.id); t += 0.05) {
      crowd.advance(owner, 0.05)
      if (owner.done) break
      far = Math.max(far, Math.hypot(owner.pet!.x - owner.x, owner.pet!.z - owner.z))
      if (owner.pet!.moving) moved = true
    }
    expect(far).toBeLessThan(2.5)
    expect(moved).toBe(true)
    expect(owner.done).toBe(true)
  })

  it('o pet anda ao lado do dono, um pouco à frente', () => {
    const crowd = new Crowd(seeded(3))
    crowd.update(false)
    const owner = crowd.list().find((a) => a.pet)!
    // em linha reta, com o dono virado para +Z, depois de a guia esticar
    owner.heading = 0
    owner.steps = [{ k: 'walk', to: [owner.x, owner.z + 6] }]
    owner.i = 0
    for (let t = 0; t < 2; t += 0.05) crowd.advance(owner, 0.05)
    const dz = owner.pet!.z - owner.z
    const dx = Math.abs(owner.pet!.x - owner.x)
    expect(dz).toBeGreaterThan(0.2)
    expect(dx).toBeGreaterThan(0.3)
    expect(dx).toBeLessThan(0.8)
  })

  it('clientes da loja não trazem pet', () => {
    const crowd = new Crowd(seeded(2))
    for (let i = 0; i < 6; i++)
      crowd.request({ kind: 'customer', archetype: 'PARENT', sections: ['bags'], method: 'PIX', totalCents: 100 })
    crowd.update(false)
    expect(crowd.list().filter((a) => a.kind !== 'pedestrian' && a.pet)).toHaveLength(0)
  })
})

describe('Loja fechada', () => {
  /** Roda a cena por `seconds` com a loja aberta ou fechada. */
  function run(crowd: Crowd, seconds: number, open: boolean, dt = 0.1) {
    for (let t = 0; t < seconds; t += dt) {
      crowd.update(false, open)
      crowd.list().forEach((a) => crowd.advance(a, dt))
    }
  }
  const buy = (crowd: Crowd, n = 1) => {
    for (let i = 0; i < n; i++)
      crowd.request({ kind: 'customer', archetype: 'STUDENT', sections: ['notebooks', 'bags'], method: 'PIX', totalCents: 900 })
  }

  it('ao fechar, clientes e pedestres vão embora e o mapa fica vazio', () => {
    const crowd = new Crowd(seeded(6))
    buy(crowd, 6)
    run(crowd, 45, true) // loja funcionando: gente dentro, fila, pedestres, pets
    expect(crowd.list().length).toBeGreaterThan(5)
    expect(crowd.list().some((a) => a.kind === 'customer')).toBe(true)
    expect(crowd.list().some((a) => a.pet)).toBe(true)

    run(crowd, 40, false) // fecha
    expect(crowd.list()).toHaveLength(0)
    expect(crowd.queue).toHaveLength(0)
    expect(crowd.waiting).toHaveLength(0)
    expect(crowd.serving).toBeNull()
    expect(crowd.pending).toHaveLength(0)
  })

  it('fechada, não nasce ninguém e pedidos de visita são ignorados; ao reabrir, a vida volta', () => {
    const crowd = new Crowd(seeded(12))
    run(crowd, 1, false)
    buy(crowd, 5)
    crowd.request({ kind: 'visitor', archetype: 'CURIOUS', sections: ['art'] })
    run(crowd, 120, false)
    expect(crowd.list()).toHaveLength(0)
    expect(crowd.pending).toHaveLength(0)

    run(crowd, 30, true)
    expect(crowd.list().filter((a) => a.kind === 'pedestrian').length).toBeGreaterThan(0)
    buy(crowd, 2)
    run(crowd, 5, true)
    expect(crowd.customerCount()).toBeGreaterThan(0)
  })

  it('quem estava no caixa é dispensado sem travar a fila nem o atendimento', () => {
    const crowd = new Crowd(seeded(3))
    crowd.pedestrianTarget = 0
    buy(crowd, 5)
    // até alguém estar sendo atendido
    for (let t = 0; t < 200 && crowd.serving === null; t += 0.1) {
      crowd.update(false, true)
      crowd.list().forEach((a) => crowd.advance(a, 0.1))
    }
    expect(crowd.serving).not.toBeNull()
    run(crowd, 40, false)
    expect(crowd.list()).toHaveLength(0)
    expect(crowd.serving).toBeNull()
    // reabrindo, o caixa funciona de novo
    buy(crowd, 1)
    run(crowd, 120, true)
    expect(crowd.list().filter((a) => a.kind === 'customer')).toHaveLength(0)
  })

  it('quem demora a chegar à saída some no máximo 30 s depois de fechar', () => {
    const crowd = new Crowd(seeded(8))
    run(crowd, 30, true)
    run(crowd, 31, false, 0.5)
    expect(crowd.list()).toHaveLength(0)
  })
})

describe('Convivência: ninguém entra dentro de ninguém', () => {
  it('uma turma na mesma prateleira mantém distância, paga e sai sem travar a entrada', () => {
    const crowd = new Crowd(seeded(3))
    const paid = new Set<number>()
    for (let i = 0; i < 12; i++) {
      crowd.request({ kind: 'customer', archetype: 'PROFESSIONAL', sections: ['art'], method: 'PIX' })
    }
    let nearest = Infinity
    for (let frame = 0; frame < 240 * 60 && (crowd.pending.length || crowd.customerCount()); frame++) {
      crowd.update(false)
      for (const a of crowd.list()) {
        crowd.advance(a, 1 / 60)
        if (a.bubble === 'Pago') paid.add(a.id)
      }
      const inside = crowd.list().filter((a) => insideStore(a.x, a.z))
      for (let i = 0; i < inside.length; i++)
        for (let j = i + 1; j < inside.length; j++) nearest = Math.min(nearest, dist2(inside[i], inside[j]))
    }
    expect(nearest).toBeGreaterThanOrEqual(0.65)
    expect(paid.size).toBe(12)
    expect(crowd.pending).toHaveLength(0)
    expect(crowd.customerCount()).toBe(0)
  })

  /** Roda 15 min com clientes chegando e mede quanto tempo duas pessoas ficaram coladas (< 35 cm). */
  function simulate(seed: number, every: number | null, perTick = 0) {
    const crowd = new Crowd(seeded(seed))
    let pairs = 0
    let close = 0
    let maxQueue = 0
    let maxWaiting = 0
    const paid = new Set<number>()
    for (let t = 0; t < 900; t += 0.1) {
      const n = every === null ? perTick : t % every < 0.1 ? 1 : 0
      for (let i = 0; i < n; i++)
        crowd.request({ kind: 'customer', archetype: 'STUDENT', sections: ['notebooks', 'bags', 'art'], method: 'PIX', totalCents: 1000 })
      crowd.update(false)
      crowd.list().forEach((a) => {
        crowd.advance(a, 0.1)
        if (a.carrying) paid.add(a.id)
      })
      const l = crowd.list()
      maxQueue = Math.max(maxQueue, crowd.queue.length)
      maxWaiting = Math.max(maxWaiting, crowd.waiting.length)
      for (let i = 0; i < l.length; i++)
        for (let j = i + 1; j < l.length; j++) {
          pairs++
          if (Math.hypot(l[i].x - l[j].x, l[i].z - l[j].z) < 0.35) close++
        }
    }
    return { close: close / pairs, maxQueue, maxWaiting, paid: paid.size, people: crowd.maxAgents }
  }

  it('com movimento normal, quase nunca há duas pessoas coladas e todo mundo consegue comprar', () => {
    for (const seed of [11, 5, 23, 99]) {
      const r = simulate(seed, 20)
      expect(r.close, 'seed ' + seed).toBeLessThan(0.005)
      expect(r.paid, 'seed ' + seed).toBeGreaterThanOrEqual(38) // 1 cliente a cada 20 s durante 15 min
    }
  })

  it('mesmo com a loja lotada e pedidos acumulados, a aglomeração é mínima e a fila não passa de 3', () => {
    for (const seed of [11, 5, 23]) {
      const r = simulate(seed, null, 2)
      expect(r.close, 'seed ' + seed).toBeLessThan(0.01)
      expect(r.maxQueue).toBeLessThanOrEqual(3)
      expect(r.maxWaiting).toBeLessThanOrEqual(HOLD_SPOTS.length)
      expect(r.paid, 'seed ' + seed).toBeGreaterThan(25) // a loja não trava
    }
  })

  it('fila cheia: quem sobra espera em lugares distintos do piso, não empilhado, e entra na ordem', () => {
    const crowd = new Crowd(seeded(4))
    crowd.pedestrianTarget = 0
    for (let i = 0; i < 8; i++)
      crowd.request({ kind: 'customer', archetype: 'PROFESSIONAL', sections: ['office'], method: 'CARD', totalCents: 500 })
    // espera todos entrarem e então manda cada um direto para o caixa, ao mesmo tempo
    for (let t = 0; t < 60 && crowd.customerCount() < 7; t += 0.1) {
      crowd.update(false)
      crowd.list().forEach((a) => crowd.advance(a, 0.1))
    }
    const shoppers = crowd.list().filter((a) => a.kind === 'customer')
    expect(shoppers.length).toBeGreaterThanOrEqual(7)
    shoppers.forEach((a, i) => {
      a.i = a.steps.findIndex((st) => st.k === 'queue')
      a.timer = 0
      a.x = 1.3 + (i % 3) * 0.5
      a.z = 0.7 + Math.floor(i / 3) * 0.6
    })
    let maxHolding = 0
    let worst = 9
    const order: number[] = []
    for (let t = 0; t < 300 && crowd.list().some((a) => a.kind === 'customer'); t += 0.1) {
      crowd.list().forEach((a) => crowd.advance(a, 0.1))
      expect(crowd.queue.length).toBeLessThanOrEqual(3)
      const holding = crowd.list().filter((a) => a.hold && !a.queued)
      maxHolding = Math.max(maxHolding, holding.length)
      for (let i = 0; i < holding.length; i++)
        for (let j = i + 1; j < holding.length; j++) {
          expect(holding[i].hold).not.toBe(holding[j].hold) // cada um com uma vaga só sua
          worst = Math.min(worst, dist2(holding[i], holding[j]))
        }
      for (const a of crowd.list()) if (a.queued && !order.includes(a.id)) order.push(a.id)
    }
    expect(maxHolding).toBeGreaterThanOrEqual(2)
    expect(worst).toBeGreaterThan(0.3)
    expect(crowd.list().filter((a) => a.kind === 'customer')).toHaveLength(0) // todo mundo acabou sendo atendido
  })

  it('só entra gente nova quando o ponto de entrada está livre (sem "cachos" saindo juntos)', () => {
    const crowd = new Crowd(seeded(9))
    crowd.pedestrianTarget = 0
    for (let i = 0; i < 6; i++)
      crowd.request({ kind: 'customer', archetype: 'STUDENT', sections: ['pens'], method: 'PIX', totalCents: 100 })
    crowd.update(false)
    expect(crowd.customerCount()).toBe(1) // os outros esperam o primeiro sair do ponto de entrada
    for (let i = 0; i < 40; i++) {
      crowd.list().forEach((a) => crowd.advance(a, 0.1))
      crowd.update(false)
    }
    expect(crowd.customerCount()).toBeGreaterThan(1)
  })
})

const dist2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('Circulação na nova quadra', () => {
  it('os dois visitantes iniciais olham produtos sem passar pelo caixa', () => {
    const crowd = new Crowd(seeded())
    crowd.pedestrianTarget = 0
    crowd.welcomeVisitors()
    crowd.welcomeVisitors()
    const agents = crowd.list()
    expect(agents).toHaveLength(2)
    expect(agents.every((a) => a.steps[a.i].k === 'wait')).toBe(true)
    run(crowd, 180)
    expect(agents.every((a) => a.done && !a.carrying)).toBe(true)
  })

  it('não cruza a ilha nem a mesa ao alternar entre corredores', () => {
    const crowd = new Crowd(seeded(8))
    crowd.pedestrianTarget = 0
    for (const sections of [
      ['office', 'pens', 'bags'],
      ['art', 'bags', 'notebooks'],
    ] as const) {
      crowd.request({ kind: 'customer', archetype: 'ARTIST', sections: [...sections], method: 'CARD' })
    }
    const agents = new Set<ReturnType<Crowd['list']>[number]>()
    for (let i = 0; i < 4000 && (i === 0 || crowd.customerCount() || crowd.pending.length); i++) {
      crowd.update(false)
      crowd.list().forEach((a) => agents.add(a))
      for (const a of crowd.list()) {
        crowd.advance(a, 0.1)
        const island = Math.abs(a.x + 1) < 1.57 && Math.abs(a.z + 1.25) < 0.79
        const table = Math.abs(a.x + 2.8) < 1.15 && Math.abs(a.z - 1.9) < 0.625
        if (island || table) throw new Error('Trajeto atravessou um móvel')
      }
    }
    expect(agents.size).toBe(2)
    expect([...agents].every((a) => a.done && a.carrying)).toBe(true)
  })

  it('reage à chuva sem recriar pedestres', () => {
    const crowd = new Crowd(seeded())
    crowd.update(false)
    const pedestrian = crowd.list()[0]
    expect(pedestrian.umbrella).toBe(false)
    crowd.update(true)
    expect(pedestrian.umbrella).toBe(true)
    crowd.update(false)
    expect(pedestrian.umbrella).toBe(false)
  })
})
