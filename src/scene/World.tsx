import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Prop } from './assets'
import { Bulb, Box, LampLight } from './primitives'
import { sceneStore } from './sceneState'
import { Model } from './model'
import { CROWN, SIDEWALK, SIDE_TREE_WIDTH_SCALE, STREET_CENTER_Z, STREET_LAMPS, TREES } from './layout'
import { ARM_HEIGHT, MASTS, type Head, type Mast } from './signals'
import { RoadTraffic } from './Vehicles'
import { CROSSINGS, signalState, traffic } from './traffic'

function StreetLamp({ x, z = 6.7 }: { x: number; z?: number }) {
  return (
    <group position={[x, SIDEWALK.h, z]}>
      <Prop
        name="lamp_street"
        fallback={
          <group>
            <mesh position={[0, 2.1, 0]} castShadow>
              <cylinderGeometry args={[0.07, 0.1, 4.2, 8]} />
              <meshStandardMaterial color="#37334a" roughness={0.6} metalness={0.3} />
            </mesh>
            <Box size={[0.9, 0.07, 0.07]} position={[-0.4, 4.15, 0]} color="#37334a" />
            <Bulb position={[-0.8, 4.05, 0]} radius={0.2} />
          </group>
        }
      />
      {/* a luz existe com placeholder ou com o modelo final (a lâmpada do .glb fica no ponto -0,8 / 3,7 / 0) */}
      <LampLight position={[-0.8, 3.7, 0]} max={42} distance={11} />
    </group>
  )
}

function Tree({
  position,
  scale,
  tint,
  lateral,
}: {
  position: [number, number, number]
  scale: number
  tint: number
  lateral?: boolean
}) {
  const leaf = ['#659e54', '#477d57', '#98b955', '#4e885a'][tint % 4]
  return (
    <Prop
      name="tree_01"
      position={position}
      rotation={lateral ? [0, Math.PI / 2, 0] : undefined}
      scale={lateral ? [scale, scale, SIDE_TREE_WIDTH_SCALE] : scale}
      fallback={
        <group>
          <mesh position={[0, 0.8, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.24, 1.6, 8]} />
            <meshStandardMaterial color="#6d4c41" roughness={0.95} />
          </mesh>
          {CROWN.map(({ x, y, z, radius }) => (
            <mesh key={y} position={[x, y, z]} castShadow>
              <icosahedronGeometry args={[radius, 2]} />
              <meshStandardMaterial color={leaf} roughness={0.9} />
            </mesh>
          ))}
        </group>
      }
    />
  )
}

const LIGHT_COLORS = ['#ff3b3b', '#ffc83b', '#3bff7a'] as const
const POLE_COLOR = '#37334a'

/**
 * Cabeça horizontal pendurada no braço, sobre a faixa dos carros: vermelho, amarelo e verde lado a lado
 * (vermelho à esquerda de quem chega). Mostra a cor do semáforo real da simulação, a mesma que faz os veículos
 * pararem. Tem lentes nas duas faces, para a câmera também ler a cor por trás.
 */
function SignalHead({ head, mats }: { head: Head; mats: THREE.MeshStandardMaterial[] }) {
  const rotationY = Math.atan2(head.faceX, head.faceZ) // a frente (+Z do modelo) encara quem chega
  return (
    <group position={[head.x, ARM_HEIGHT - 0.55, head.z]} rotation={[0, rotationY, 0]}>
      <Box size={[0.06, 0.3, 0.06]} position={[0, 0.42, 0]} color={POLE_COLOR} />
      <Box size={[1.12, 0.4, 0.3]} color="#1d1d22" />
      {[1, -1].flatMap((face) =>
        mats.map((mat, i) => (
          <group key={face + '/' + i}>
            <mesh position={[(i - 1) * 0.34 * face, 0, face * 0.17]} material={mat}>
              <sphereGeometry args={[0.11, 12, 8]} />
            </mesh>
            {/* viseira sobre cada lente */}
            <Box size={[0.26, 0.04, 0.14]} position={[(i - 1) * 0.34 * face, 0.15, face * 0.21]} color="#111114" cast={false} />
          </group>
        )),
      )}
    </group>
  )
}

/** Um mastro de esquina com um braço para cada via; cada braço leva uma cabeça sobre a faixa. */
function SignalMast({ mast }: { mast: Mast }) {
  // um jogo de lentes por cabeça: [vermelho, amarelo, verde]
  const sets = useMemo(
    () =>
      mast.heads.map(() =>
        LIGHT_COLORS.map(
          (c) => new THREE.MeshStandardMaterial({ color: '#111', emissive: c, emissiveIntensity: 0.05, toneMapped: false }),
        ),
      ),
    [mast],
  )
  useEffect(() => () => sets.flat().forEach((m) => m.dispose()), [sets])
  useFrame(() => {
    mast.heads.forEach((h, k) => {
      const phase = signalState(h.alongZ, traffic.time)
      sets[k][0].emissiveIntensity = phase === 'red' ? 3 : 0.05
      sets[k][1].emissiveIntensity = phase === 'yellow' ? 3 : 0.05
      sets[k][2].emissiveIntensity = phase === 'green' ? 3 : 0.05
    })
  })
  return (
    <group>
      <mesh position={[mast.x, SIDEWALK.h + ARM_HEIGHT / 2 + 0.1, mast.z]} castShadow>
        <cylinderGeometry args={[0.07, 0.1, ARM_HEIGHT + 0.2, 8]} />
        <meshStandardMaterial color={POLE_COLOR} roughness={0.6} metalness={0.3} />
      </mesh>
      {mast.heads.map((h, k) => {
        // o braço sai do mastro até a cabeça, ao longo de X (via no eixo Z) ou de Z (via no eixo X)
        const alongX = h.alongZ
        const len = Math.abs(alongX ? h.x - mast.x : h.z - mast.z)
        const mid: [number, number, number] = [(h.x + mast.x) / 2, ARM_HEIGHT, (h.z + mast.z) / 2]
        return (
          <group key={k}>
            <Box size={alongX ? [len, 0.1, 0.1] : [0.1, 0.1, len]} position={mid} color={POLE_COLOR} />
            <SignalHead head={h} mats={sets[k]} />
          </group>
        )
      })}
    </group>
  )
}

const asphalt = '#58616e',
  paving = '#cbc8c0',
  white = '#fff9df',
  metal = '#364453'
const centerZ = STREET_CENTER_Z

/** Quadras de 24 m. Faixas e travessias ficam alguns milímetros acima do asfalto. */
function streets(layer: 'paving' | 'near' | 'far') {
  const buildings = layer !== 'paving'
  const m = new Model()
  if (!buildings) {
    m.box('#90ad77', 0, -0.16, 0, 200, 0.3, 200)
    for (const axis of [-36, -12, 12, 36]) {
      m.box(asphalt, axis, 0.012, centerZ, 5.5, 0.047, 110)
      m.box(asphalt, 0, 0.01, axis + centerZ, 110, 0.046, 5.5)
      for (const block of [-24, 0, 24]) {
        for (let j = -6; j <= 6; j += 3) {
          m.box(white, block + j, 0.039, axis + centerZ, 1.55, 0.006, 0.099)
          m.box(white, axis, 0.039, block + centerZ + j, 0.099, 0.006, 1.55)
        }
        for (const sign of [-1, 1]) {
          for (let j = -3; j <= 3; j++) {
            m.box(white, block + sign * 8.26, 0.04, axis + centerZ + j * 0.69, 1.35, 0.006, 0.38)
            m.box(white, axis + j * 0.69, 0.04, centerZ + block + sign * 8.26, 0.38, 0.006, 1.35)
          }
        }
      }
    }
  }
  if (!buildings) {
    // linhas de parada: uma por sentido, na faixa de quem chega, logo antes da faixa de pedestres
    for (const a of [-12, 12])
      for (const c of CROSSINGS)
        for (const d of [1, -1]) {
          m.box(white, c - d * 5.3, 0.039, centerZ + a + d * 1.45, 0.3, 0.006, 2.6) // ruas no eixo X
          m.box(white, a - d * 1.45, 0.039, centerZ + c - d * 5.3, 2.6, 0.006, 0.3) // ruas no eixo Z
        }
  }
  for (const x of [-24, 0, 24])
    for (const z of [-24, 0, 24]) {
      const mid = z + centerZ
      if (!buildings) {
        m.box('#ebe3d5', x, 0.02, mid, 18.5, 0.071, 18.5)
        m.box(paving, x, 0.04, mid, 18.18, 0.042, 18.18)
        for (let j = -8; j <= 8; j += 2) {
          m.box('#afaead', x + j, 0.062, mid, 0.018, 0.002, 18.1)
          m.box('#afaead', x, 0.062, mid + j, 18.1, 0.002, 0.018)
        }
        continue
      }
      if (!x && !z) continue
      if (z > 0 !== (layer === 'near')) continue
      m.box('#92b070', x, 0.075, mid, 14.1, 0.07, 14)
      for (const side of [-1, 1]) {
        const cx = x + 3.52 * side
        const h = 4 + Math.abs((x + z) / 24 + side) * 1.25
        const c = side === 1 ? '#e7bd98' : '#d9dbd7'
        m.box(c, cx, h / 2, mid, 6.78, h, 11.8)
        m.box('#fcf3e6', cx, h, mid, 7, 0.22, 12.1)
        m.box('#a7a6a3', cx, h + 0.11, mid, 6.4, 0.06, 11.5)
        m.box('#dbd6c8', cx - 1, h + 0.42, mid, 2.3, 0.64, 1.5)
        for (const face of [-1, 1]) {
          const front = mid + face * 5.94
          m.box(metal, cx, 1.36, front, 5.99, 2.62, 0.11)
          m.box('#63849a', cx, 1.39, front + face * 0.062, 5.74, 2.28, 0.02)
          for (let j = -2; j <= 2; j++) m.box(metal, cx + j, 1.34, front + face * 0.09, 0.076, 2.5, 0.13)
          m.box(side === 1 ? '#b06040' : '#46786f', cx, 2.8, front, 6.22, 0.3, 1.23)
          for (let y = 3.68; y < h - 0.54; y += 1.94) {
            for (let j = -1; j <= 1; j++) m.box('#577087', cx + j * 1.9, y, front, 1.28, 1.11, 0.1)
          }
        }
        for (let y = 1.8; y < h - 0.52; y += 2)
          for (let j = -2; j <= 2; j++) {
            m.box('#51667b', cx + side * 3.4, y, mid + j * 2.24, 0.08, 1.25, 1.43)
            m.box('#f6e1bd', cx + side * 3.48, y - 0.65, mid + j * 2.24, 0.23, 0.11, 1.62)
          }
      }
    }
  if (buildings) return m.build()
  for (const x of [-7.18, 7.18]) {
    m.box('#ece5d4', x, 0.151, -0.8, 1.46, 0.18, 9.6)
    m.box('#799850', x, 0.245, -0.8, 1.32, 0.05, 9.42)
    for (let j = 0; j < 15; j++) m.oval(j % 2 ? '#689152' : '#558558', x, 0.346, 3.42 - j * 0.595, 0.474, 0.31, 0.478)
  }
  m.box('#86a663', 0, 0.09, -7.37, 15.8, 0.093, 3.85)
  for (const x of [-5, 1]) {
    for (let j = 0; j < 4; j++) m.box('#b47441', x, 0.52, 6.38 + j * 0.119, 1.88, 0.08, 0.101)
    for (const sign of [-1, 1]) m.box(metal, x + sign * 0.73, 0.29, 6.55, 0.1, 0.47, 0.46)
  }
  return m.build()
}

export function World() {
  const town = useMemo(() => streets('paving'), [])
  const buildings = useMemo(() => streets('near'), [])
  const far = useMemo(() => streets('far'), [])
  const neighbors = useRef<THREE.Mesh>(null)
  useFrame(() => {
    neighbors.current!.visible = sceneStore.get().view !== 'Fachada'
  })
  return (
    <group>
      <mesh geometry={far} receiveShadow castShadow>
        <meshStandardMaterial vertexColors />
      </mesh>
      <mesh ref={neighbors} geometry={buildings} receiveShadow castShadow>
        <meshStandardMaterial vertexColors />
      </mesh>
      <mesh geometry={town} receiveShadow castShadow>
        <meshStandardMaterial vertexColors roughness={0.88} />
      </mesh>
      {STREET_LAMPS.map(([x, z]) => (
        <StreetLamp key={x} x={x} z={z} />
      ))}
      {MASTS.map((m) => (
        <SignalMast key={m.x + '/' + m.z} mast={m} />
      ))}
      {TREES.map(([x, z, scale, lateral], i) => (
        <Tree key={i} position={[x, 0.06, z]} scale={scale} tint={i} lateral={lateral} />
      ))}
      <RoadTraffic />
    </group>
  )
}
