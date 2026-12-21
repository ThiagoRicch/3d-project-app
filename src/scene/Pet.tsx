import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { Prop } from './assets'
import type { Agent, Pet, PetKind } from './crowd'
import { groundY } from './layout'
import { Model } from './model'

// Cachorros (grande e pequeno) e gato na guia. O corpo é uma peça só; pernas e rabo são articulados
// e mexem conforme a distância andada. Chaves para trocar por .glb: `pet_dog`, `pet_small_dog`, `pet_cat`
// (veja docs/ASSETS.md): a frente aponta para +Z e a origem fica no chão, embaixo do corpo.

interface Spec {
  scale: number
  ears: 'flop' | 'point'
  tail: 'wag' | 'up'
  /** comprimento do focinho (1 = cachorro grande) */
  snout: number
  /** largura do corpo (1 = cachorro grande) */
  body: number
}
const SPECS: Record<PetKind, Spec> = {
  dog: { scale: 1, ears: 'flop', tail: 'wag', snout: 1, body: 1 },
  small_dog: { scale: 0.58, ears: 'point', tail: 'wag', snout: 0.7, body: 1.05 },
  cat: { scale: 0.55, ears: 'point', tail: 'up', snout: 0.4, body: 0.82 },
}

const LEG = 0.36
const LEG_SPOTS: readonly [x: number, z: number][] = [
  [0.085, 0.2], // frente direita
  [-0.085, 0.2], // frente esquerda
  [0.085, -0.2], // traseira direita
  [-0.085, -0.2], // traseira esquerda
]
/** Pares diagonais andam juntos: FD + TE e FE + TD. */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

const cache = new Map<string, T.BufferGeometry>()
function cached(key: string, build: () => T.BufferGeometry) {
  let g = cache.get(key)
  if (!g) cache.set(key, (g = build()))
  return g
}

function bodyGeometry(pet: Pet) {
  const { coat, accent, kind } = pet
  return cached(`body/${kind}/${coat}/${accent}`, () => {
    const s = SPECS[kind]
    const m = new Model()
    const b = s.body
    m.oval(coat, 0, 0.48, 0, 0.14 * b, 0.15, 0.3)
    m.oval(coat, 0, 0.47, 0.17, 0.13 * b, 0.16, 0.14)
    m.oval(accent, 0, 0.41, 0.2, 0.09 * b, 0.1, 0.11)
    m.oval(coat, 0, 0.5, -0.2, 0.13 * b, 0.14, 0.15)
    m.oval(coat, 0, 0.6, 0.27, 0.07, 0.11, 0.07)
    m.oval(coat, 0, 0.66, 0.37, 0.085, 0.085, 0.1)
    const sn = s.snout
    m.box(accent, 0, 0.63, 0.45 + 0.05 * sn, 0.07, 0.06, 0.12 * sn, 0.02)
    m.oval('#1b1b1f', 0, 0.64, 0.45 + 0.1 * sn + 0.01, 0.03, 0.022, 0.02)
    for (const side of [-1, 1]) {
      m.oval('#15151a', side * 0.045, 0.685, 0.43, 0.013, 0.013, 0.013)
      if (s.ears === 'flop') m.oval(coat, side * 0.08, 0.65, 0.35, 0.02, 0.065, 0.04, side * 0.15)
      else m.add(new T.ConeGeometry(0.036, 0.1, 4), coat, side * 0.05, 0.76, 0.34)
    }
    // coleira vermelha
    m.add(new T.TorusGeometry(0.075, 0.011, 6, 14), '#c0392b', 0, 0.6, 0.29)
    return m.build()
  })
}

function legGeometry(pet: Pet) {
  const { coat, accent } = pet
  return cached(`leg/${coat}/${accent}`, () => {
    const m = new Model()
    m.oval(coat, 0, -0.17, 0, 0.038, 0.19, 0.04)
    m.oval(accent, 0, -LEG + 0.015, 0.015, 0.045, 0.025, 0.06)
    return m.build()
  })
}

function tailGeometry(pet: Pet) {
  const { coat, kind } = pet
  return cached(`tail/${kind}/${coat}`, () => {
    const m = new Model()
    if (SPECS[kind].tail === 'up') m.add(new T.CapsuleGeometry(0.022, 0.32, 4, 8).rotateX(-0.2), coat, 0, 0.2, -0.04)
    else m.add(new T.CapsuleGeometry(0.025, 0.2, 4, 8).rotateX(-0.7), coat, 0, 0.09, -0.07)
    return m.build()
  })
}

const UP = new T.Vector3(0, 1, 0)
const dir = new T.Vector3()
const from = new T.Vector3()
const to = new T.Vector3()

/** O bichinho de um pedestre, com a guia ligando a mão do dono à coleira. */
export function PetView({ agent }: { agent: Agent }) {
  const pet = agent.pet!
  const spec = SPECS[pet.kind]
  const root = useRef<T.Group>(null)
  const legs = useRef<(T.Group | null)[]>([])
  const tail = useRef<T.Group>(null)
  const leash = useRef<T.Mesh>(null)
  const body = bodyGeometry(pet)
  const leg = legGeometry(pet)
  const tailGeo = tailGeometry(pet)

  useFrame(({ clock }) => {
    const r = root.current
    if (!r) return
    const gy = groundY(pet.x, pet.z)
    const bob = pet.moving ? Math.abs(Math.sin(pet.phase)) * 0.012 : 0
    r.position.set(pet.x, gy + bob * spec.scale, pet.z)
    r.rotation.y = pet.heading
    const swing = pet.moving ? 0.62 : 0
    legs.current.forEach((g, i) => {
      if (g) g.rotation.x += (Math.sin(pet.phase + LEG_PHASE[i]) * swing - g.rotation.x) * 0.5
    })
    if (tail.current) {
      const t = clock.elapsedTime + agent.id
      tail.current.rotation.y = spec.tail === 'wag' ? Math.sin(t * (pet.moving ? 11 : 6)) * 0.45 : Math.sin(t * 2) * 0.18
    }

    // guia: da mão do dono (mesmo lado do pet) até a coleira
    const m = leash.current
    if (!m) return
    const h = agent.heading
    const sc = agent.look.scale
    const lx = pet.side * 0.26 * sc
    const lz = 0.06 * sc
    from.set(
      agent.x + lx * Math.cos(h) + lz * Math.sin(h),
      groundY(agent.x, agent.z) + 0.72 * sc,
      agent.z - lx * Math.sin(h) + lz * Math.cos(h),
    )
    to.set(
      pet.x + Math.sin(pet.heading) * 0.3 * spec.scale,
      gy + 0.6 * spec.scale,
      pet.z + Math.cos(pet.heading) * 0.3 * spec.scale,
    )
    dir.subVectors(to, from)
    const len = dir.length()
    m.position.addVectors(from, to).multiplyScalar(0.5)
    m.scale.set(1, Math.max(len, 0.001), 1)
    m.quaternion.setFromUnitVectors(UP, dir.normalize())
  })

  return (
    <>
      <group ref={root}>
        <Prop
          name={'pet_' + pet.kind}
          fallback={
            // a escala vale só para o placeholder: um .glb já vem no tamanho real
            <group scale={spec.scale}>
              <mesh geometry={body} castShadow receiveShadow>
                <meshStandardMaterial vertexColors roughness={0.9} />
              </mesh>
              {LEG_SPOTS.map(([x, z], i) => (
                <group key={i} ref={(g) => void (legs.current[i] = g)} position={[x, LEG, z]}>
                  <mesh geometry={leg} castShadow>
                    <meshStandardMaterial vertexColors roughness={0.9} />
                  </mesh>
                </group>
              ))}
              <group ref={tail} position={[0, spec.tail === 'up' ? 0.5 : 0.55, -0.3]}>
                <mesh geometry={tailGeo} castShadow>
                  <meshStandardMaterial vertexColors roughness={0.9} />
                </mesh>
              </group>
            </group>
          }
        />
      </group>
      <mesh ref={leash} frustumCulled={false}>
        <cylinderGeometry args={[0.011, 0.011, 1, 5]} />
        <meshStandardMaterial color="#c0392b" roughness={0.7} />
      </mesh>
    </>
  )
}
