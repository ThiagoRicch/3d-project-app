import { Architecture } from './Architecture'
import { Model } from './model'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Section } from '../api/types'
import { Prop } from './assets'
import { ATTENDANT, COUNTER, PACKING_TABLE, SECTION_COLOR, SHELVES, STORE } from './layout'
import { Box, LampLight, useSky } from './primitives'
import { PersonView } from './Person'
import type { Agent, Crowd } from './crowd'
import { isStoreOpenNow, updateInteriorLight, interiorLight } from './sceneState'

const FLOOR = STORE.floorH
const WALL = '#f4e8d9'
const TRIM = '#2e4153'

/** Prateleira com moldura, 4 tábuas e produtos coloridos. */
function Shelf({ section }: { section: Section }) {
  const cfg = SHELVES[section]
  const [w, d] = cfg.size
  const color = SECTION_COLOR[section]
  const items = useMemo(() => {
    // produtos "fixos" (sempre iguais para a mesma seção): caixinhas de alturas e tons variados
    let seed = section.length * 97
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const out: { x: number; board: number; h: number; wd: number; tint: number }[] = []
    for (let b = 0; b < 4; b++) {
      let x = -w / 2 + 0.2
      while (x < w / 2 - 0.25) {
        const wd = 0.14 + rnd() * 0.16
        out.push({ x: x + wd / 2, board: b, h: 0.18 + rnd() * 0.22, wd, tint: rnd() })
        x += wd + 0.05
      }
    }
    return out
  }, [section, w])
  const shelf = useMemo(() => {
    const m = new Model()
    const base = new THREE.Color(color)
    m.box('#ad774d', 0, 1.07, -d / 2 + 0.03, w, 2.15, 0.06)
    for (const side of [-1, 1]) m.box('#e0b37c', side * (w / 2 - 0.035), 1.07, 0, 0.07, 2.15, d)
    for (const y of [0.08, 0.6, 1.1, 1.6, 2.1]) m.box('#fbe4bd', 0, y, 0, w, 0.055, d)
    for (const it of items) {
      const y = 0.134 + it.board * 0.5 + it.h / 2
      const tint =
        '#' +
        base
          .clone()
          .offsetHSL((it.tint - 0.5) * 0.16, 0, (it.tint - 0.5) * 0.28)
          .getHexString()
      m.box(tint, it.x, y, 0.02, it.wd, it.h, d * 0.66)
      m.box('#fff3df', it.x, y + 0.036, 0.208, it.wd * 0.62, 0.033, 0.009)
    }
    return m.build()
  }, [items, w, d, color])
  return (
    <mesh geometry={shelf} receiveShadow castShadow>
      <meshStandardMaterial vertexColors />
    </mesh>
  )
}

function Counter() {
  const geo = useMemo(() => {
    const m = new Model()
    const [w, d] = COUNTER.size
    const navy = '#253c58',
      cream = '#f3e4cd'
    m.box(cream, 0, 0.5, 0, w, 1, d, 0.025)
    m.box('#8554b2', 0, 1.04, 0, w + 0.12, 0.08, d + 0.12, 0.029)
    // Monitor sobre pedestal, teclado e leitor de pagamento.
    m.box(navy, -0.68, 1.098, -0.07, 0.45, 0.035, 0.26, 0.014)
    m.box(navy, -0.68, 1.24, -0.07, 0.082, 0.32, 0.066)
    m.box(navy, -0.68, 1.444, -0.07, 0.588, 0.362, 0.057, 0.021)
    m.box('#c3dbf1', -0.68, 1.45, -0.044, 0.09, 0.029, 0.013)
    m.box(navy, -0.68, 1.105, -0.306, 0.47, 0.049, 0.142, 0.016)
    m.box(navy, 0.13, 1.127, 0.24, 0.166, 0.094, 0.243, 0.022)
    m.box('#98d6d0', 0.13, 1.177, 0.189, 0.125, 0.009, 0.101)
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        m.box(i === 2 && j === 2 ? '#43c975' : cream, 0.091 + i * 0.04, 1.178, 0.27 + j * 0.031, 0.029, 0.011, 0.017)
    for (let i = 0; i < 2; i++) {
      const x = 0.734 + i * 0.401
      m.box(i === 0 ? '#9561c9' : '#eab051', x, 1.284, -0.08, 0.35, 0.41, 0.188, 0.008)
      m.add(new THREE.TorusGeometry(0.093, 0.009, 8, 24, Math.PI), navy, x, 1.489, -0.08)
      m.box(cream, x, 1.277, 0.018, 0.124, 0.048, 0.011)
    }
    return m.build()
  }, [])
  return (
    <mesh geometry={geo} receiveShadow castShadow>
      <meshStandardMaterial vertexColors />
    </mesh>
  )
}

/** Pedidos online esperando preparo: uma caixinha de papelão por pedido (até 9) sobre a bancada de embalagem. */
function PackingTable({ boxes }: { boxes: number }) {
  const n = Math.min(9, boxes)
  return (
    <group position={[PACKING_TABLE[0], FLOOR, PACKING_TABLE[1]]}>
      <Prop
        name="packing_table"
        fallback={
          <group>
            <Box size={[1.9, 0.08, 0.85]} position={[0, 0.9, 0]} color="#d7ccc8" />
            {[
              [-0.85, -0.38],
              [0.85, -0.38],
              [-0.85, 0.38],
              [0.85, 0.38],
            ].map(([x, z], i) => (
              <Box key={i} size={[0.07, 0.9, 0.07]} position={[x, 0.45, z]} color="#8d6e63" />
            ))}
            <Box size={[1.9, 0.04, 0.85]} position={[0, 0.35, 0]} color="#bcaaa4" />
          </group>
        }
      />
      {/* as caixas aparecem com o placeholder ou com o modelo final da mesa (tampo a 0,94 m do chão) */}
      {Array.from({ length: n }).map((_, i) => (
        <Prop
          key={i}
          name="box_stack"
          position={[-0.7 + (i % 3) * 0.55, 0.94, -0.2 + Math.floor(i / 3) * 0.3]}
          rotation={[0, (i % 3) * 0.2 - 0.2, 0]}
          fallback={<Box size={[0.42, 0.22 + (i % 2) * 0.06, 0.26]} position={[0, 0.12, 0]} color="#c8a26b" />}
        />
      ))}
    </group>
  )
}
function Plant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.2, 0.5, 10]} />
        <meshStandardMaterial color="#c9a27a" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.85, 0]} castShadow>
        <icosahedronGeometry args={[0.45, 1]} />
        <meshStandardMaterial color="#4caf50" roughness={0.9} flatShading />
      </mesh>
    </group>
  )
}

function InteriorLights() {
  const sky = useSky()
  const refs = [useRef<THREE.PointLight>(null), useRef<THREE.PointLight>(null), useRef<THREE.PointLight>(null)]
  useFrame((_, dt) => {
    // com a loja fechada o nível cai a zero e as luzes do teto apagam por completo
    updateInteriorLight(Math.min(dt, 0.1))
    const k = Math.max(sky.current.lamps, 0.18) * interiorLight.level
    refs.forEach((r) => r.current && (r.current.intensity = 24 * k))
  })
  return (
    <>
      <pointLight ref={refs[0]} position={[-3, 2.9, -2]} color="#ffe6c4" distance={10} decay={2} />
      <pointLight ref={refs[1]} position={[1.5, 2.9, 0.5]} color="#ffe6c4" distance={10} decay={2} />
      <pointLight ref={refs[2]} position={[4.5, 2.9, -1.5]} color="#fff1d5" distance={9} decay={2} />
    </>
  )
}

/** A atendente fixa atrás do balcão: atende quando alguém está pagando, senão fica de prontidão. */
export function Attendant({ crowd }: { crowd: Crowd }) {
  const agent = useMemo<Agent>(
    () => ({
      id: 9999,
      kind: 'pedestrian',
      archetype: null,
      look: {
        body: 'adult_f',
        shirt: '#a575d1',
        pants: '#263238',
        hair: '#3e2723',
        hairStyle: 'long',
        scale: 1.0,
        accessory: 'none',
      },
      x: ATTENDANT[0],
      z: ATTENDANT[1],
      heading: 0,
      steps: [],
      i: 0,
      timer: 0,
      speed: 0,
      anim: 'idle',
      carrying: false,
      umbrella: false,
      bubble: null,
      done: false,
      queued: false,
      walkPhase: 0,
    }),
    [],
  )
  return (
    <PersonView
      agent={agent}
      hidden={() => !isStoreOpenNow()}
      step={() => {
        agent.anim = crowd.serving !== null ? 'pay' : 'idle'
      }}
    />
  )
}

export function StoreBuilding({ boxes, storeName, crowd }: { boxes: number; storeName: string; crowd: Crowd }) {
  const cx = (STORE.x0 + STORE.x1) / 2
  const cz = (STORE.z0 + STORE.z1) / 2
  const w = STORE.x1 - STORE.x0
  const d = STORE.z1 - STORE.z0
  return (
    <group>
      <Prop
        name="store_shell"
        fallback={
          <group>
            {/* piso */}
            <Box size={[w + 0.3, FLOOR, d + 0.3]} position={[cx, FLOOR / 2, cz]} color="#b09d83" roughness={0.7} />
            <Architecture crowd={crowd} name={storeName} />
            {/* paredes do fundo */}
            <Box
              size={[w + 0.3, STORE.wallH, 0.25]}
              position={[cx, FLOOR + STORE.wallH / 2, STORE.z0 - 0.12]}
              color={WALL}
            />
            <Box
              size={[0.25, STORE.wallH, d + 0.3]}
              position={[STORE.x0 - 0.12, FLOOR + STORE.wallH / 2, cz]}
              color={WALL}
            />
            <Box size={[w + 0.3, 0.3, 0.3]} position={[cx, FLOOR + 0.15, STORE.z0 - 0.1]} color={TRIM} />
            <Box size={[0.3, 0.3, d + 0.3]} position={[STORE.x0 - 0.1, FLOOR + 0.15, cz]} color={TRIM} />
            {/* muretas da frente (corte da maquete), com vão para a porta */}
            <Box size={[8, 0.12, 0.14]} position={[-2, FLOOR + 0.06, STORE.z1 + 0.05]} color={TRIM} />
            <Box size={[2, 0.12, 0.14]} position={[5, FLOOR + 0.06, STORE.z1 + 0.05]} color={TRIM} />
            <Box size={[0.14, 0.12, d + 0.1]} position={[STORE.x1 + 0.05, FLOOR + 0.06, cz]} color={TRIM} />
          </group>
        }
      />

      {(Object.keys(SHELVES) as Section[]).map((s) => (
        <Prop
          key={s}
          name={`shelf_${s}`}
          position={[SHELVES[s].pos[0], FLOOR, SHELVES[s].pos[1]]}
          rotation={[0, SHELVES[s].rotY, 0]}
          fallback={<Shelf section={s} />}
        />
      ))}
      <Prop name="counter" position={[COUNTER.pos[0], FLOOR, COUNTER.pos[1]]} fallback={<Counter />} />
      <PackingTable boxes={boxes} />
      <Plant position={[5.4, FLOOR, 3.2]} />
      <Plant position={[-5.4, FLOOR, 3.4]} />
      <InteriorLights />
      <LampLight position={[3, 2.6, 5.2]} color="#ffe3bf" max={14} distance={7} always={0.25} indoor />
    </group>
  )
}
