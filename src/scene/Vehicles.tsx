import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { Prop } from './assets'
import { Model } from './model'
import { Bulb } from './primitives'
import { solveLeg, traffic, vehiclePose, type Vehicle } from './traffic'

// Carros, motos (com piloto, algumas com baú de entregas) e bicicletas (com ciclista pedalando).
// Quem decide por onde cada um anda é a simulação em `traffic.ts` (semáforo, distância, faixas);
// aqui só se desenha o resultado. Para trocar por um .glb basta listar `car_01`/`car_02`, `moto_01` e/ou
// `bike_01` no manifesto (veja docs/ASSETS.md). A frente de cada modelo aponta para +X.

const WHITE = '#ffffff'

const geometries = new Map<string, T.BufferGeometry>()
function cached(key: string, build: () => T.BufferGeometry) {
  let g = geometries.get(key)
  if (!g) {
    g = build()
    geometries.set(key, g)
  }
  return g
}

type P2 = readonly [number, number]

/** Peça alongada entre dois pontos do plano XY (a profundidade fica em `z`). */
function seg(m: Model, color: string, a: P2, b: P2, z: number, r: number, depth = r) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  m.oval(color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, r, len / 2 + r * 0.5, depth, Math.atan2(-(b[0] - a[0]), b[1] - a[1]))
}

/** Posiciona o grupo raiz de um veículo a partir da simulação. */
function follow(root: T.Group | null, v: Vehicle) {
  if (!root) return
  const p = vehiclePose(v)
  root.position.set(p.x, 0, p.z)
  root.rotation.y = p.heading
}

// ---------------------------------------------------------------- carro

function carShape(paint: string) {
  return cached('car/' + paint, () => {
    const m = new Model()
    m.box(paint, 0, 0.58, 0, 3.22, 0.64, 1.49, 0.2)
    m.box('#243d52', -0.12, 0.981, 0, 1.98, 0.739, 1.39, 0.25)
    m.box(paint, -0.135, 1.312, 0, 1.78, 0.124, 1.32, 0.1)
    for (const side of [-1, 1]) {
      m.box(paint, -0.15, 1, side * 0.691, 0.093, 0.52, 0.026)
      m.box('#252e3b', side * 1.59, 0.47, 0, 0.064, 0.1, 1.25)
      m.box('#fffbe7', 1.59, 0.697, 0.463 * side, 0.052, 0.13, 0.33)
      m.box('#ce3d36', -1.59, 0.67, 0.46 * side, 0.056, 0.157, 0.31)
      for (const x of [-1.03, 1.03]) {
        m.add(new T.CylinderGeometry(0.322, 0.322, 0.209, 18).rotateX(Math.PI / 2), '#212939', x, 0.349, side * 0.694)
        m.add(new T.CylinderGeometry(0.171, 0.171, 0.218, 16).rotateX(Math.PI / 2), '#b9c0c7', x, 0.349, side * 0.699)
      }
    }
    return m.build()
  })
}

function Car({ vehicle }: { vehicle: Vehicle }) {
  const root = useRef<T.Group>(null)
  const shape = carShape(vehicle.paint)
  useFrame(() => follow(root.current, vehicle))
  return (
    <group ref={root}>
      <Prop
        name={vehicle.dir === 1 ? 'car_01' : 'car_02'}
        fallback={
          <group>
            <mesh geometry={shape} receiveShadow castShadow>
              <meshStandardMaterial vertexColors />
            </mesh>
            {[-1, 1].map((side) => (
              <group key={side} position={[1.617, 0.697, side * 0.465]} scale={[0.45, 0.62, 1.36]}>
                <Bulb position={[0, 0, 0]} radius={0.098} />
              </group>
            ))}
          </group>
        }
      />
    </group>
  )
}

// ---------------------------------------------------------------- moto

const MOTO_WHEEL = 0.3
const MOTO_AXLES = [0.62, -0.62] as const

function motoWheel() {
  return cached('moto/wheel', () => {
    const m = new Model()
    const w = 0.12
    m.add(new T.CylinderGeometry(MOTO_WHEEL, MOTO_WHEEL, w, 20).rotateX(Math.PI / 2), '#1b1f26', 0, 0, 0)
    m.add(new T.CylinderGeometry(MOTO_WHEEL * 0.55, MOTO_WHEEL * 0.55, w * 1.04, 14).rotateX(Math.PI / 2), '#b9c0c7', 0, 0, 0)
    for (let i = 0; i < 3; i++)
      m.add(new T.BoxGeometry(MOTO_WHEEL * 0.95, 0.03, w * 1.1).rotateZ((i * Math.PI) / 3), '#59616d', 0, 0, 0)
    return m.build()
  })
}

// A moto inteira cabe em 0,4 m de largura (±0,2): o corredor entre os carros é estreito.
function motoBody(r: Vehicle) {
  return cached(`moto/${r.paint}/${r.shirt}/${r.pants}/${r.helmet}/${r.delivery}`, () => {
    const m = new Model()
    const { paint, shirt, pants, helmet } = r
    // moto
    m.box('#2a2f38', -0.05, 0.38, 0, 0.46, 0.3, 0.24, 0.04)
    m.box(paint, 0.2, 0.74, 0, 0.46, 0.2, 0.26, 0.07)
    m.box('#1a1a1d', -0.28, 0.74, 0, 0.62, 0.1, 0.24, 0.04)
    m.box(paint, -0.7, 0.78, 0, 0.3, 0.09, 0.2, 0.03)
    m.box(paint, -0.62, 0.6, 0, 0.52, 0.04, 0.16)
    m.box(paint, 0.66, 0.65, 0, 0.36, 0.04, 0.14)
    m.box('#ce3d36', -0.86, 0.76, 0, 0.04, 0.05, 0.12)
    m.box('#222222', 0.42, 0.99, 0, 0.05, 0.04, 0.4)
    m.box('#8e959d', 0.38, 1.08, 0.18, 0.04, 0.06, 0.03)
    m.box('#8e959d', 0.38, 1.08, -0.18, 0.04, 0.06, 0.03)
    m.oval('#dfe5ea', 0.52, 0.88, 0, 0.08, 0.08, 0.09)
    for (const side of [-1, 1]) {
      m.add(new T.BoxGeometry(0.04, 0.72, 0.04).rotateZ(0.286), '#7c8590', 0.52, 0.64, side * 0.09)
      m.box('#2a2f38', -0.35, 0.32, side * 0.1, 0.6, 0.05, 0.04)
    }
    m.box('#8e959d', -0.35, 0.28, 0.14, 0.7, 0.07, 0.07, 0.02)
    // baú de entregas
    if (r.delivery) {
      m.box('#d9482b', -0.72, 1.06, 0, 0.5, 0.42, 0.38, 0.04)
      m.box('#f2e3c9', -0.72, 1.28, 0, 0.5, 0.04, 0.38)
    }
    // piloto: tronco inclinado para a frente, capacete sem rosto, braços no guidão, pernas dobradas
    m.oval(shirt, -0.14, 1.18, 0, 0.16, 0.3, 0.18, -0.4)
    m.oval(helmet, 0.0, 1.6, 0, 0.15, 0.15, 0.13)
    m.oval('#202833', 0.1, 1.6, 0, 0.07, 0.07, 0.11)
    for (const side of [-1, 1]) {
      seg(m, shirt, [-0.02, 1.38], [0.4, 1.0], side * 0.16, 0.05)
      m.oval('#2a2f38', 0.42, 0.99, side * 0.18, 0.045, 0.045, 0.045)
      seg(m, pants, [-0.3, 0.84], [0.1, 0.8], side * 0.12, 0.075)
      seg(m, pants, [0.1, 0.8], [0.02, 0.36], side * 0.12, 0.062)
      m.box('#1d1d20', 0.06, 0.3, side * 0.12, 0.22, 0.08, 0.1, 0.02)
    }
    return m.build()
  })
}

function Motorbike({ vehicle }: { vehicle: Vehicle }) {
  const root = useRef<T.Group>(null)
  const wheels = useRef<(T.Group | null)[]>([])
  const body = motoBody(vehicle)
  const wheel = motoWheel()
  useFrame(() => {
    follow(root.current, vehicle)
    const spin = -vehicle.odo / MOTO_WHEEL
    for (const w of wheels.current) if (w) w.rotation.z = spin
  })
  return (
    <group ref={root}>
      <Prop
        name="moto_01"
        fallback={
          <group>
            <mesh geometry={body} castShadow receiveShadow>
              <meshStandardMaterial vertexColors roughness={0.6} />
            </mesh>
            {MOTO_AXLES.map((x, i) => (
              <group key={x} ref={(g) => void (wheels.current[i] = g)} position={[x, MOTO_WHEEL, 0]}>
                <mesh geometry={wheel} castShadow>
                  <meshStandardMaterial vertexColors roughness={0.8} />
                </mesh>
              </group>
            ))}
            <Bulb position={[0.58, 0.88, 0]} radius={0.055} />
          </group>
        }
      />
    </group>
  )
}

// ---------------------------------------------------------------- bicicleta

const BIKE_WHEEL = 0.34
const BIKE_AXLES = [0.52, -0.52] as const
const HIP: P2 = [-0.18, 0.93]
const BOTTOM_BRACKET: P2 = [0, 0.32]
const CRANK = 0.17
const L1 = 0.42
const L2 = 0.42

function bikeWheel() {
  return cached('bike/wheel', () => {
    const m = new Model()
    m.add(new T.TorusGeometry(BIKE_WHEEL - 0.03, 0.03, 6, 22), '#1d2128', 0, 0, 0)
    m.add(new T.CylinderGeometry(0.04, 0.04, 0.07, 8).rotateX(Math.PI / 2), '#b9c0c7', 0, 0, 0)
    for (let i = 0; i < 3; i++) m.add(new T.BoxGeometry((BIKE_WHEEL - 0.04) * 2, 0.012, 0.012).rotateZ((i * Math.PI) / 3), '#aab2bb', 0, 0, 0)
    return m.build()
  })
}

function bikeBody(r: Vehicle) {
  return cached(`bike/${r.paint}/${r.shirt}/${r.helmet}`, () => {
    const m = new Model()
    const { paint, shirt, helmet } = r
    // quadro
    const rear: P2 = [-0.52, 0.34]
    const front: P2 = [0.52, 0.34]
    const seatTop: P2 = [-0.2, 0.84]
    const headTop: P2 = [0.4, 0.8]
    const headLow: P2 = [0.44, 0.7]
    for (const [a, b] of [
      [rear, BOTTOM_BRACKET],
      [BOTTOM_BRACKET, seatTop],
      [seatTop, headTop],
      [BOTTOM_BRACKET, headLow],
      [seatTop, rear],
      [headLow, front],
    ] as const)
      seg(m, paint, a, b, 0, 0.02)
    for (const side of [-1, 1]) {
      seg(m, paint, rear, [-0.2, 0.36], side * 0.05, 0.014)
      seg(m, '#7c8590', headLow, front, side * 0.05, 0.014)
    }
    m.box('#222222', 0.4, 0.93, 0, 0.04, 0.03, 0.4)
    seg(m, '#222222', headTop, [0.4, 0.93], 0, 0.014)
    m.box('#1a1a1d', -0.2, 0.87, 0, 0.2, 0.04, 0.1, 0.015)
    m.box('#8e959d', -0.6, 0.55, 0, 0.3, 0.025, 0.16)
    m.box(paint, 0.07, 0.34, 0, 0.14, 0.14, 0.014)
    // ciclista: tronco inclinado, capacete, braços no guidão
    m.oval(shirt, -0.09, 1.2, 0, 0.15, 0.3, 0.17, -0.33)
    m.oval(helmet, 0.06, 1.63, 0, 0.14, 0.12, 0.12)
    m.oval('#202833', 0.15, 1.62, 0, 0.05, 0.05, 0.1)
    for (const side of [-1, 1]) {
      seg(m, shirt, [0.0, 1.42], [0.4, 0.94], side * 0.16, 0.045)
      m.oval('#2a2f38', 0.4, 0.93, side * 0.18, 0.04, 0.04, 0.04)
    }
    return m.build()
  })
}

function bikeLegs() {
  return {
    thigh: cached('bike/thigh', () => {
      const m = new Model()
      m.oval(WHITE, 0, -L1 / 2, 0, 0.07, L1 / 2 + 0.03, 0.07)
      return m.build()
    }),
    shin: cached('bike/shin', () => {
      const m = new Model()
      m.oval(WHITE, 0, -L2 / 2, 0, 0.055, L2 / 2 + 0.03, 0.055)
      m.box('#1d1d20', 0.05, -L2 - 0.02, 0, 0.2, 0.07, 0.1, 0.02)
      return m.build()
    }),
  }
}

function Bicycle({ vehicle }: { vehicle: Vehicle }) {
  const root = useRef<T.Group>(null)
  const wheels = useRef<(T.Group | null)[]>([])
  const thighs = useRef<(T.Group | null)[]>([])
  const shins = useRef<(T.Group | null)[]>([])
  const pedals = useRef<(T.Mesh | null)[]>([])
  const body = bikeBody(vehicle)
  const wheel = bikeWheel()
  const legs = bikeLegs()
  useFrame(() => {
    follow(root.current, vehicle)
    const spin = -vehicle.odo / BIKE_WHEEL
    for (const w of wheels.current) if (w) w.rotation.z = spin
    // 1,55 volta de pedivela por metro andado: parado no sinal, o ciclista também para de pedalar
    for (let i = 0; i < 2; i++) {
      const a = vehicle.odo * 1.55 + i * Math.PI
      const pedal: P2 = [BOTTOM_BRACKET[0] + CRANK * Math.cos(a), BOTTOM_BRACKET[1] + CRANK * Math.sin(a)]
      const leg = solveLeg(HIP, [pedal[0], pedal[1] + 0.08], L1, L2)
      const thigh = thighs.current[i]
      const shin = shins.current[i]
      if (thigh) thigh.rotation.z = leg.thigh
      if (shin) shin.rotation.z = leg.shin
      pedals.current[i]?.position.set(pedal[0], pedal[1], (i ? -1 : 1) * 0.13)
    }
  })
  return (
    <group ref={root}>
      <Prop
        name="bike_01"
        fallback={
          <group>
            <mesh geometry={body} castShadow receiveShadow>
              <meshStandardMaterial vertexColors roughness={0.6} />
            </mesh>
            {BIKE_AXLES.map((x, i) => (
              <group key={x} ref={(g) => void (wheels.current[i] = g)} position={[x, BIKE_WHEEL, 0]}>
                <mesh geometry={wheel} castShadow>
                  <meshStandardMaterial vertexColors roughness={0.8} />
                </mesh>
              </group>
            ))}
            {[0, 1].map((i) => (
              <group key={i}>
                <group ref={(g) => void (thighs.current[i] = g)} position={[HIP[0], HIP[1], (i ? -1 : 1) * 0.1]}>
                  <mesh geometry={legs.thigh} castShadow>
                    <meshStandardMaterial vertexColors color={vehicle.pants} roughness={0.85} />
                  </mesh>
                  <group ref={(g) => void (shins.current[i] = g)} position={[0, -L1, 0]}>
                    <mesh geometry={legs.shin} castShadow>
                      <meshStandardMaterial vertexColors color={vehicle.pants} roughness={0.85} />
                    </mesh>
                  </group>
                </group>
                <mesh ref={(m) => void (pedals.current[i] = m)}>
                  <boxGeometry args={[0.12, 0.025, 0.09]} />
                  <meshStandardMaterial color="#2a2f38" />
                </mesh>
              </group>
            ))}
            <Bulb position={[0.47, 0.88, 0]} radius={0.035} />
          </group>
        }
      />
    </group>
  )
}

/** Avança a simulação uma vez por quadro e desenha todos os veículos. */
export function RoadTraffic() {
  useFrame((_, dt) => traffic.step(Math.min(dt, 0.1)))
  return (
    <>
      {traffic.vehicles.map((v) =>
        v.kind === 'car' ? (
          <Car key={v.id} vehicle={v} />
        ) : v.kind === 'moto' ? (
          <Motorbike key={v.id} vehicle={v} />
        ) : (
          <Bicycle key={v.id} vehicle={v} />
        ),
      )}
    </>
  )
}
